using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;
using Simulation.Models;

namespace Warehouse.Api.Tests;

[Collection("Postgres")]
public sealed class ScenarioIntegrationTests(PostgresFixture fixture)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private static CreateWarehouseRequest MainWarehouse(bool assign = true)
    {
        var cells = new List<CellInput>();
        foreach (var row in new[] { 2, 3, 5, 6, 9, 10 })
            foreach (var col in new[] { 2, 3, 4, 7, 8, 9, 12, 13 })
                cells.Add(new(new(row, col), CellType.Shelf));
        var pickups = new[] { new Position(0, 2), new(0, 7), new(0, 12) };
        var dropoffs = new[] { new Position(11, 3), new(11, 8), new(11, 13) };
        cells.AddRange(pickups.Select(p => new CellInput(p, CellType.Pickup)));
        cells.AddRange(dropoffs.Select(p => new CellInput(p, CellType.Dropoff)));
        return new("Main Warehouse integration", 12, 16, cells,
            [new(new(0, 0), 100, 5), new(new(0, 5), 100, 5), new(new(0, 10), 100, 5)],
            pickups.Select((p, i) => new InitialTask(p, dropoffs[i], 2, 3 - i)).ToList(), assign);
    }

    private static async Task<WarehouseSnapshot> Read(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{response.StatusCode}: {body}");
        return JsonSerializer.Deserialize<WarehouseSnapshot>(body, Json)!;
    }

    private Task<WarehouseSnapshot> Create(bool assign = true) => Create(MainWarehouse(assign));
    private async Task<WarehouseSnapshot> Create(CreateWarehouseRequest request)
        => await Read(await fixture.Client.PostAsJsonAsync("/api/warehouses/", request, Json));

    private async Task<WarehouseSnapshot> Command(WarehouseSnapshot w, string route)
        => await Read(await fixture.Client.PostAsJsonAsync($"/api/warehouses/{w.Id}/{route}",
            new { expectedRevision = w.Revision }));

    [PostgresFact]
    public async Task MainWarehouseCompletesThreeDeliveriesAndPersistsCollisionFreeTicks()
    {
        var w = await Create();
        Assert.Equal(192, w.Cells.Count);
        Assert.Equal(48, w.Cells.Count(c => c.Type == CellType.Shelf));
        Assert.Equal(3, w.Robots.Count);
        Assert.Equal(3, w.Assignments.Count(a => a.Active));
        Assert.Equal(0, w.Revision);
        for (var tick = 0; tick < 100 && w.Tasks.Any(t => t.Status != DeliveryStatus.Completed); tick++)
        {
            var before = w;
            w = await Command(w, "ticks");
            Assert.Equal(before.Tick + 1, w.Tick);
            Assert.Equal(before.Revision + 1, w.Revision);
            Assert.Equal(3, w.Robots.Select(r => r.Position).Distinct().Count());
            Assert.Equal(3, w.Reservations.Count);
            foreach (var robot in w.Robots)
            {
                var previous = before.Robots.Single(r => r.Id == robot.Id);
                var distance = Math.Abs(previous.Position.Row - robot.Position.Row)
                    + Math.Abs(previous.Position.Column - robot.Position.Column);
                Assert.InRange(distance, 0, 1);
                Assert.Equal(previous.Battery - distance, robot.Battery);
                Assert.DoesNotContain(w.Cells, c => c.Position == robot.Position && c.Type == CellType.Shelf);
                Assert.DoesNotContain(w.Robots.Where(r => r.Id != robot.Id), other =>
                    robot.Position == before.Robots.Single(r => r.Id == other.Id).Position
                    && other.Position == previous.Position);
                var reservation = w.Reservations.Single(r => r.RobotId == robot.Id);
                Assert.Equal(previous.Position, reservation.From);
                Assert.Equal(robot.Position, reservation.To);
                Assert.Equal(w.Tick, reservation.Tick);
            }
            // Separate HTTP request and DbContext: state must survive reload, not just memory.
            var reload = await Read(await fixture.Client.GetAsync($"/api/warehouses/{w.Id}"));
            Assert.Equal(JsonSerializer.Serialize(w, Json), JsonSerializer.Serialize(reload, Json));
        }
        Assert.All(w.Tasks, t => Assert.Equal(DeliveryStatus.Completed, t.Status));
        Assert.All(w.Robots, r => { Assert.Equal(RobotState.Idle, r.State); Assert.False(r.CarryingItem); });
        Assert.All(w.Assignments, a => { Assert.False(a.Active); Assert.NotNull(a.EndedAtTick); });
    }

    [PostgresFact]
    public async Task InvalidInitialScenarioDoesNotPersistAnyPart()
    {
        await using var db = fixture.CreateContext();
        var before = await db.Warehouses.CountAsync();
        var request = MainWarehouse() with { Robots = [new(new(2, 2), 100, 5)] };
        var response = await fixture.Client.PostAsJsonAsync("/api/warehouses/", request, Json);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("blocked_cell", await response.Content.ReadAsStringAsync());
        var unassignable = MainWarehouse() with { Robots = [new(new(0, 0), 100, 5)] };
        response = await fixture.Client.PostAsJsonAsync("/api/warehouses/", unassignable, Json);
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("no_eligible_task", await response.Content.ReadAsStringAsync());
        Assert.Equal(before, await db.Warehouses.CountAsync());
    }

    [PostgresFact]
    public async Task PriorityAssignmentCancellationAndFailurePersist()
    {
        var w = await Create(false);
        w = await Command(w, "tasks/assign-next");
        var assigned = Assert.Single(w.Tasks, t => t.Status == DeliveryStatus.Assigned);
        Assert.Equal(3, assigned.Priority);
        w = await Command(w, $"tasks/{assigned.Id}/cancel");
        Assert.Equal(DeliveryStatus.Cancelled, w.Tasks.Single(t => t.Id == assigned.Id).Status);
        w = await Command(w, "tasks/assign-next");
        assigned = Assert.Single(w.Tasks, t => t.Status == DeliveryStatus.Assigned);
        Assert.Equal(2, assigned.Priority);
        w = await Command(w, $"tasks/{assigned.Id}/fail");
        Assert.Equal(DeliveryStatus.Failed, w.Tasks.Single(t => t.Id == assigned.Id).Status);
        Assert.All(w.Assignments, a => Assert.False(a.Active));
        var reload = await Read(await fixture.Client.GetAsync($"/api/warehouses/{w.Id}"));
        Assert.Equal(JsonSerializer.Serialize(w, Json), JsonSerializer.Serialize(reload, Json));
    }

    [PostgresFact]
    public async Task CorsAllowsOnlyConfiguredFrontendOrigin()
    {
        foreach (var origin in new[] { "https://warehouse.example", "https://untrusted.example" })
        {
            using var request = new HttpRequestMessage(HttpMethod.Options, "/api/warehouses/");
            request.Headers.Add("Origin", origin);
            request.Headers.Add("Access-Control-Request-Method", "POST");
            request.Headers.Add("Access-Control-Request-Headers", "content-type");
            var response = await fixture.Client.SendAsync(request);
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
            if (origin == "https://warehouse.example")
                Assert.Equal(origin, Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
            else
                Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
        }
    }
}
