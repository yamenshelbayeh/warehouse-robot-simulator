using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Simulation.Models;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;

namespace Warehouse.Api.Tests;

[Collection("Postgres")]
public sealed class ScenarioRestartAndAssignmentTests(PostgresFixture fixture)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    [PostgresFact]
    public async Task RestartClonesOnlyStartingSetupAndLeavesCompletedRunUntouched()
    {
        var source = await Create("Restart demonstration", [new(new(0, 0), 86, 5)], assign: true);
        Assert.True(source.CanRestart);
        for (var tick = 0; tick < 6; tick++)
            source = await Command(source, "ticks");
        Assert.Equal(DeliveryStatus.Completed, Assert.Single(source.Tasks).Status);
        Assert.Equal(82, Assert.Single(source.Robots).Battery);
        Assert.Single(source.Reservations);
        source = await Command(source, "tasks", new
        {
            expectedRevision = source.Revision,
            pickup = new Position(0, 1), dropoff = new Position(0, 4), load = 3, priority = 9
        });
        await WarehouseCommandTests.Problem(await fixture.Client.PostAsJsonAsync(Path(source, "restart"),
            new { expectedRevision = 0 }), HttpStatusCode.Conflict, "stale_revision");

        using var response = await fixture.Client.PostAsJsonAsync(Path(source, "restart"),
            new { expectedRevision = source.Revision });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var restarted = await Read(response);
        Assert.Equal(Path(restarted), response.Headers.Location?.OriginalString);
        Assert.NotEqual(source.Id, restarted.Id);
        Assert.Equal((0L, 0L), (restarted.Tick, restarted.Revision));
        Assert.True(restarted.CanRestart);
        Assert.Empty(restarted.Reservations);
        Assert.Equal(source.Cells, restarted.Cells);
        var robot = Assert.Single(restarted.Robots);
        Assert.Equal(new Position(0, 0), robot.Position);
        Assert.Equal(86, robot.Battery);
        Assert.False(robot.CarryingItem);
        Assert.False(robot.PossibleDeadlock);
        Assert.Equal(0, robot.WaitTicks);
        var task = Assert.Single(restarted.Tasks);
        Assert.Equal((DeliveryStatus.Assigned, 2, 4), (task.Status, task.Load, task.Priority));
        var assignment = Assert.Single(restarted.Assignments);
        Assert.True(assignment.Active);
        Assert.Null(assignment.EndedAtTick);
        Assert.Equal((task.Id, robot.Id, 0L), (assignment.TaskId, assignment.RobotId, assignment.AssignedAtTick));
        Assert.Equal(JsonSerializer.Serialize(source, Json), JsonSerializer.Serialize(await Load(source), Json));
        Assert.Equal(JsonSerializer.Serialize(restarted, Json), JsonSerializer.Serialize(await Load(restarted), Json));
        Assert.Equal(1, (await Command(restarted, "ticks")).Tick);
    }

    [PostgresFact]
    public async Task FirstTickSavesManuallyConfiguredScenarioAndOlderRunsCannotGuessTheirStart()
    {
        var source = await Create(new string('A', 100),
            [new(new(0, 0), 70, 5), new(new(1, 0), 81, 5)], assign: false);
        using var disabled = await fixture.Client.PutAsJsonAsync(Path(source, "robots/2/enabled"),
            new { expectedRevision = source.Revision, enabled = false });
        source = await Read(disabled);
        var task = Assert.Single(source.Tasks);
        source = await Command(source, $"tasks/{task.Id}/assign", new { expectedRevision = source.Revision, robotId = 1 });
        source = await Command(source, "ticks");
        var copy = await Command(source, "restart");
        Assert.Equal(100, copy.Name.Length);
        Assert.Equal((70, 81), (copy.Robots[0].Battery, copy.Robots[1].Battery));
        Assert.False(copy.Robots[1].Enabled);
        Assert.Equal(new Position(0, 0), copy.Robots[0].Position);
        var repeated = await Command(copy, "restart");
        Assert.Equal(copy.Name, repeated.Name);

        // Simulate a pre-migration run which has moved without a recorded setup.
        await using var db = fixture.CreateContext();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"""UPDATE "Warehouses" SET "ScenarioSeed" = NULL WHERE "Id" = {source.Id}""");
        Assert.False((await Load(source)).CanRestart);
        await WarehouseCommandTests.Problem(await fixture.Client.PostAsJsonAsync(Path(source, "restart"),
            new { expectedRevision = source.Revision }), HttpStatusCode.Conflict, "restart_unavailable");
        await WarehouseCommandTests.Problem(await fixture.Client.PostAsJsonAsync(Path(copy, "restart"),
            new { expectedRevision = (long?)null }), HttpStatusCode.BadRequest, "revision_required");
    }

    [PostgresFact]
    public async Task EligibilityUsesDomainRulesAndManualAssignmentCanChooseANondefaultRobot()
    {
        var warehouse = await Create("Assignment options",
            [new(new(0, 0), 100, 5), new(new(1, 0), 100, 5), new(new(1, 1), 10, 5),
             new(new(1, 2), 100, 1), new(new(1, 3), 100, 5)], assign: false);
        using var disabled = await fixture.Client.PutAsJsonAsync(Path(warehouse, "robots/5/enabled"),
            new { expectedRevision = warehouse.Revision, enabled = false });
        warehouse = await Read(disabled);
        var task = Assert.Single(warehouse.Tasks);
        var assignmentPath = $"tasks/{task.Id}/assign";
        var optionsPath = $"tasks/{task.Id}/eligible-robots";
        var options = await fixture.Client.GetFromJsonAsync<AssignmentOptions>(Path(warehouse, optionsPath));
        Assert.NotNull(options);
        Assert.Equal(warehouse.Revision, options.Revision);
        Assert.Equal(new[] { 1, 2 }, options.EligibleRobotIds);
        foreach (var robotId in new[] { 3, 4, 5 })
            await WarehouseCommandTests.Problem(await fixture.Client.PostAsJsonAsync(Path(warehouse, assignmentPath),
                new { expectedRevision = warehouse.Revision, robotId }), HttpStatusCode.Conflict, "robot_ineligible");
        Assert.Empty((await Load(warehouse)).Assignments);
        warehouse = await Command(warehouse, assignmentPath,
            new { expectedRevision = options.Revision, robotId = 2 });
        Assert.Equal(2, Assert.Single((await Load(warehouse)).Assignments).RobotId);
        await WarehouseCommandTests.Problem(await fixture.Client.PostAsJsonAsync(Path(warehouse, assignmentPath),
            new { expectedRevision = options.Revision, robotId = 1 }), HttpStatusCode.Conflict, "stale_revision");
        await WarehouseCommandTests.Problem(await fixture.Client.GetAsync(Path(warehouse, optionsPath)),
            HttpStatusCode.Conflict, "task_not_pending");
    }

    [PostgresFact]
    public async Task RestartBeforeFirstTickRetainsPendingDeliveriesWithoutAssigningThem()
    {
        var source = await Create("Pending delivery", [new(new(0, 0), 100, 5)], assign: false);
        var copy = await Command(source, "restart");
        Assert.True(copy.CanRestart);
        Assert.Equal(DeliveryStatus.Pending, Assert.Single(copy.Tasks).Status);
        Assert.Empty(copy.Assignments);
        Assert.Empty(copy.Reservations);
        Assert.Equal(0, copy.Tick);
        Assert.Equal(DeliveryStatus.Assigned, Assert.Single((await Command(copy, "tasks/assign-next")).Tasks).Status);
        Assert.Empty((await Load(source)).Assignments);
    }

    private async Task<WarehouseSnapshot> Create(string name, List<InitialRobot> robots, bool assign)
    {
        using var response = await fixture.Client.PostAsJsonAsync("/api/warehouses/", new CreateWarehouseRequest(
            name, 2, 5, [new(new(0, 1), CellType.Pickup), new(new(0, 4), CellType.Dropoff)],
            robots, [new(new(0, 1), new(0, 4), 2, 4)], assign), Json);
        return await Read(response);
    }

    private async Task<WarehouseSnapshot> Command(WarehouseSnapshot warehouse, string route, object? body = null)
    {
        using var response = await fixture.Client.PostAsJsonAsync(Path(warehouse, route),
            body ?? new { expectedRevision = warehouse.Revision }, Json);
        return await Read(response);
    }

    private async Task<WarehouseSnapshot> Load(WarehouseSnapshot warehouse)
    {
        using var response = await fixture.Client.GetAsync(Path(warehouse));
        return await Read(response);
    }

    private static string Path(WarehouseSnapshot warehouse, string? route = null)
        => route is null ? $"/api/warehouses/{warehouse.Id}" : $"/api/warehouses/{warehouse.Id}/{route}";

    private static async Task<WarehouseSnapshot> Read(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{response.StatusCode}: {body}");
        return Assert.IsType<WarehouseSnapshot>(JsonSerializer.Deserialize<WarehouseSnapshot>(body, Json));
    }
}
