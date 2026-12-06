using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Simulation.Models;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;

namespace Warehouse.Api.Tests;

[Collection("Postgres")]
public sealed class WarehouseCommandTests(PostgresFixture fixture)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private const string Warehouses = "/api/warehouses/";

    [PostgresFact]
    public async Task EnablingAndDisablingAffectsDispatchAndPersistsAcrossRequests()
    {
        var w = await Create(new CreateWarehouseRequest("Dispatch controls", 2, 4,
            [new(new(0, 1), CellType.Pickup), new(new(0, 3), CellType.Dropoff)],
            [new(new(0, 0), 100, 5), new(new(1, 0), 100, 1)],
            [new(new(0, 1), new(0, 3), 2, 5)]));
        var path = Warehouses + w.Id;
        var task = Assert.Single(w.Tasks);
        const string enabled = "/robots/1/enabled";

        w = await Snapshot(await fixture.Client.PutAsJsonAsync(path + enabled,
            new { expectedRevision = w.Revision, enabled = false }));
        Assert.Equal(1, w.Revision);
        Assert.False(w.Robots[0].Enabled);
        Assert.False((await Load(w)).Robots[0].Enabled);

        await Problem(await fixture.Client.PostAsJsonAsync(path + "/tasks/assign-next",
            new { expectedRevision = w.Revision }), HttpStatusCode.Conflict, "no_eligible_task");
        await Problem(await fixture.Client.PostAsJsonAsync(path + $"/tasks/{task.Id}/assign",
            new { expectedRevision = w.Revision, robotId = 1 }), HttpStatusCode.Conflict, "robot_ineligible");
        await Problem(await fixture.Client.PutAsJsonAsync(path + "/robots/99/enabled",
            new { expectedRevision = w.Revision, enabled = true }), HttpStatusCode.NotFound, "robot_not_found");
        await AssertUnchanged(w);

        w = await Snapshot(await fixture.Client.PutAsJsonAsync(path + enabled,
            new { expectedRevision = w.Revision, enabled = true }));
        Assert.Equal(2, w.Revision);
        Assert.True(w.Robots[0].Enabled);
        w = await Snapshot(await fixture.Client.PostAsJsonAsync(path + "/tasks/assign-next",
            new { expectedRevision = w.Revision }));
        Assert.Equal(3, w.Revision);
        Assert.Equal(DeliveryStatus.Assigned, Assert.Single(w.Tasks).Status);
        var assignment = Assert.Single(w.Assignments);
        Assert.Equal((task.Id, 1, true), (assignment.TaskId, assignment.RobotId, assignment.Active));

        await Problem(await fixture.Client.PutAsJsonAsync(path + enabled,
            new { expectedRevision = w.Revision, enabled = false }), HttpStatusCode.Conflict, "robot_busy");
        await Problem(await fixture.Client.PutAsJsonAsync(path + "/cells/1/1",
            new { expectedRevision = w.Revision, type = "Shelf" }), HttpStatusCode.Conflict, "layout_in_use");
        await AssertUnchanged(w);

        w = await Snapshot(await fixture.Client.PostAsJsonAsync(path + $"/tasks/{task.Id}/cancel",
            new { expectedRevision = w.Revision }));
        w = await Snapshot(await fixture.Client.PutAsJsonAsync(path + enabled,
            new { expectedRevision = w.Revision, enabled = false }));
        Assert.Equal(5, w.Revision);
        Assert.False(w.Robots[0].Enabled);
        Assert.False(Assert.Single(w.Assignments).Active);
        Assert.Equal(DeliveryStatus.Cancelled, Assert.Single(w.Tasks).Status);
        await AssertUnchanged(w);
    }

    [PostgresFact]
    public async Task CellChangesPersistAndInvalidEditsNeverAdvanceRevision()
    {
        var w = await Create(new CreateWarehouseRequest("Layout controls", 2, 4,
            [new(new(0, 1), CellType.Pickup), new(new(0, 3), CellType.Dropoff)],
            [new(new(0, 0), 100, 5)], [new(new(0, 1), new(0, 3), 2, 5)]));
        var path = Warehouses + w.Id + "/cells/";
        Task<HttpResponseMessage> Edit(string cell, string type, long? revision)
            => fixture.Client.PutAsJsonAsync(path + cell, new { expectedRevision = revision, type });

        w = await Snapshot(await Edit("1/1", "Shelf", w.Revision));
        Assert.Equal(1, w.Revision);
        Assert.Equal(CellType.Shelf, w.Cells.Single(c => c.Position == new Position(1, 1)).Type);
        await AssertUnchanged(w);
        await Problem(await Edit("1/1", "Empty", 0), HttpStatusCode.Conflict, "stale_revision");
        await Problem(await Edit("1/1", "Empty", null), HttpStatusCode.BadRequest, "revision_required");
        await Problem(await Edit("0/0", "Shelf", w.Revision), HttpStatusCode.Conflict, "occupied_cell");
        await Problem(await Edit("0/1", "Empty", w.Revision), HttpStatusCode.Conflict, "task_station_in_use");
        await Problem(await Edit("0/3", "Empty", w.Revision), HttpStatusCode.Conflict, "task_station_in_use");
        foreach (var outside in new[] { "-1/0", "2/0", "0/-1", "0/4" })
            await Problem(await Edit(outside, "Shelf", w.Revision), HttpStatusCode.BadRequest, "outside_grid");
        await AssertUnchanged(w);

        w = await Snapshot(await Edit("0/1", "Pickup", w.Revision));
        Assert.Equal(2, w.Revision);
        Assert.Equal(CellType.Pickup, w.Cells.Single(c => c.Position == new Position(0, 1)).Type);
        Assert.Equal(DeliveryStatus.Pending, Assert.Single(w.Tasks).Status);
        await AssertUnchanged(w);
    }

    [PostgresFact]
    public async Task CreateAndListExposeLocationTrimmedNamesAndCurrentState()
    {
        var suffix = Guid.NewGuid().ToString("N");
        var last = await Create(new CreateWarehouseRequest($" Z-{suffix} ", 1, 3));
        using var created = await fixture.Client.PostAsJsonAsync(Warehouses,
            new CreateWarehouseRequest($" A-{suffix} ", 2, 2), Json);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var first = await Snapshot(created);
        Assert.Equal(Warehouses + first.Id, created.Headers.Location?.OriginalString);
        Assert.Equal($"A-{suffix}", first.Name);
        Assert.Equal(4, first.Cells.Count);
        Assert.All(first.Cells, cell => Assert.Equal(CellType.Empty, cell.Type));
        first = await Snapshot(await fixture.Client.PostAsJsonAsync(Warehouses + first.Id + "/ticks",
            new { expectedRevision = first.Revision }));
        using var response = await fixture.Client.GetAsync(Warehouses);
        response.EnsureSuccessStatusCode();
        var list = await response.Content.ReadFromJsonAsync<WarehouseSummary[]>();
        Assert.NotNull(list);
        var selected = list.Where(w => w.Id == first.Id || w.Id == last.Id).ToArray();
        Assert.Equal(new[]
        {
            new WarehouseSummary(first.Id, $"A-{suffix}", 2, 2, 1, 1),
            new WarehouseSummary(last.Id, $"Z-{suffix}", 1, 3, 0, 0)
        }, selected);
        await Problem(await fixture.Client.GetAsync(Warehouses + Guid.NewGuid()), HttpStatusCode.NotFound, "warehouse_not_found");
    }

    [PostgresFact]
    public async Task MalformedPayloadsAndOutOfRangeTaskDataAreRejectedAtomically()
    {
        var w = await Create(new CreateWarehouseRequest("Validation", 1, 4,
            [new(new(0, 1), CellType.Pickup), new(new(0, 3), CellType.Dropoff)]));
        var path = Warehouses + w.Id;
        var pickup = new Position(0, 1);
        var dropoff = new Position(0, 3);
        foreach (var payload in new[]
        {
            new { pickup = (Position?)null, dropoff = (Position?)dropoff },
            new { pickup = (Position?)pickup, dropoff = (Position?)null }
        })
        {
            await Problem(await fixture.Client.PostAsJsonAsync(path + "/tasks",
                new { expectedRevision = 0, payload.pickup, payload.dropoff, load = 1, priority = 1 }),
                HttpStatusCode.BadRequest, "missing_position");
        }
        foreach (var (load, priority) in new[] { (0, 1), (1001, 1), (1, -1), (1, 11) })
        {
            await Problem(await fixture.Client.PostAsJsonAsync(path + "/tasks",
                new { expectedRevision = 0, pickup, dropoff, load, priority }),
                HttpStatusCode.BadRequest, "invalid_task");
        }
        await Problem(await fixture.Client.PostAsJsonAsync(path + "/tasks",
            new { expectedRevision = 0, pickup, dropoff = new Position(0, 2), load = 1, priority = 1 }),
            HttpStatusCode.BadRequest, "invalid_stations");
        foreach (var (battery, capacity) in new[] { (-1, 1), (101, 1), (100, 0), (100, 1001) })
        {
            await Problem(await fixture.Client.PostAsJsonAsync(path + "/robots",
                new { expectedRevision = 0, position = new Position(0, 0), battery, capacity }),
                HttpStatusCode.BadRequest, "invalid_robot");
        }
        using var malformed = new StringContent("{", Encoding.UTF8, "application/json");
        await Problem(await fixture.Client.PostAsync(path + "/ticks", malformed),
            HttpStatusCode.BadRequest, "invalid_request");
        using var plain = new StringContent("{}", Encoding.UTF8, "text/plain");
        using var rejectedMedia = await fixture.Client.PostAsync(path + "/ticks", plain);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, rejectedMedia.StatusCode);
        Assert.Empty(await rejectedMedia.Content.ReadAsStringAsync());
        using var numeric = new StringContent("""{"expectedRevision":0,"type":1}""", Encoding.UTF8, "application/json");
        await Problem(await fixture.Client.PutAsync(path + "/cells/0/0", numeric),
            HttpStatusCode.BadRequest, "invalid_request");
        await AssertUnchanged(w);
    }

    [PostgresFact]
    public async Task ConcurrentLayoutAndRobotCommandsCommitOnlyOneChange()
    {
        var w = await Create(new CreateWarehouseRequest("Concurrent commands", 1, 3,
            Robots: [new(new(0, 0), 100, 5)]));
        var path = Warehouses + w.Id;
        fixture.Gate.Arm(w.Id);
        HttpResponseMessage[] responses;
        try
        {
            responses = await Task.WhenAll(
                fixture.Client.PutAsJsonAsync(path + "/cells/0/1",
                    new { expectedRevision = w.Revision, type = "Shelf" }),
                fixture.Client.PutAsJsonAsync(path + "/robots/1/enabled",
                    new { expectedRevision = w.Revision, enabled = false }));
        }
        finally
        {
            fixture.Gate.Disarm();
        }
        bool editWon = responses[0].IsSuccessStatusCode;
        var committed = await Snapshot(responses[editWon ? 0 : 1]);
        await Problem(responses[editWon ? 1 : 0], HttpStatusCode.Conflict, "concurrent_change");
        Assert.Equal(w.Revision + 1, committed.Revision);
        Assert.Equal(editWon, Assert.Single(committed.Robots).Enabled);
        Assert.Equal(editWon ? CellType.Shelf : CellType.Empty,
            committed.Cells.Single(c => c.Position == new Position(0, 1)).Type);
        await AssertUnchanged(committed);
    }

    [PostgresFact]
    public async Task InvalidInitialCollectionsNeverCreatePartialWarehouses()
    {
        var name = Guid.NewGuid().ToString("N");
        foreach (var (data, error) in new (string, string)[]
        {
            (""","cells":[null]""", "invalid_cell"),
            (""","robots":[null]""", "invalid_robot"),
            (""","tasks":[null]""", "invalid_task"),
            (""","cells":[{"position":{"row":0,"column":0},"type":"Shelf"},{"position":{"row":0,"column":0},"type":"Empty"}]""", "duplicate_cell")
        })
        {
            using var json = new StringContent(
                $$"""{"name":"{{name}}","rows":1,"columns":2{{data}}}""",
                Encoding.UTF8, "application/json");
            await Problem(await fixture.Client.PostAsync(Warehouses, json), HttpStatusCode.BadRequest, error);
        }
        foreach (var invalid in new[] { "", "   ", new string('x', 101) })
        {
            await Problem(await fixture.Client.PostAsJsonAsync(Warehouses,
                new CreateWarehouseRequest(invalid, 1, 2), Json), HttpStatusCode.BadRequest, "invalid_name");
        }
        var list = await fixture.Client.GetFromJsonAsync<WarehouseSummary[]>(Warehouses);
        Assert.NotNull(list);
        Assert.DoesNotContain(list, x => x.Name == name);
    }

    private async Task<WarehouseSnapshot> Create(CreateWarehouseRequest request)
        => await Snapshot(await fixture.Client.PostAsJsonAsync(Warehouses, request, Json));

    private async Task<WarehouseSnapshot> Load(WarehouseSnapshot warehouse)
        => await Snapshot(await fixture.Client.GetAsync(Warehouses + warehouse.Id));

    private async Task AssertUnchanged(WarehouseSnapshot expected)
        => Assert.Equal(JsonSerializer.Serialize(expected, Json), JsonSerializer.Serialize(await Load(expected), Json));

    private static async Task<WarehouseSnapshot> Snapshot(HttpResponseMessage response)
    {
        using (response)
        {
            var body = await response.Content.ReadAsStringAsync();
            Assert.True(response.IsSuccessStatusCode, $"{response.StatusCode}: {body}");
            return Assert.IsType<WarehouseSnapshot>(JsonSerializer.Deserialize<WarehouseSnapshot>(body, Json));
        }
    }

    internal static async Task Problem(HttpResponseMessage response, HttpStatusCode status, string code,
        bool includesCode = true)
    {
        using (response)
        {
            var body = await response.Content.ReadAsStringAsync();
            Assert.True(response.StatusCode == status, $"Expected {status}, got {response.StatusCode}: {body}");
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            using var problem = JsonDocument.Parse(body);
            Assert.Equal((int)status, problem.RootElement.GetProperty("status").GetInt32());
            Assert.Equal(code, problem.RootElement.GetProperty("title").GetString());
            if (includesCode)
                Assert.Equal(code, problem.RootElement.GetProperty("code").GetString());
            Assert.False(string.IsNullOrWhiteSpace(problem.RootElement.GetProperty("detail").GetString()));
        }
    }

    private sealed record WarehouseSummary(Guid Id, string Name, int Rows, int Columns, long Tick, long Revision);
}
