
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;

namespace Warehouse.Api.Tests;

[Collection("Postgres")]
public sealed class WaitTrackingPersistenceTests(
    PostgresFixture fixture)
{
    private static readonly JsonSerializerOptions Json =
        new(JsonSerializerDefaults.Web)
        {
            Converters = { new JsonStringEnumConverter() }
        };

    private static async Task<WarehouseSnapshot> Read(
        HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();

        Assert.True(
            response.IsSuccessStatusCode,
            $"{response.StatusCode}: {body}");

        return JsonSerializer.Deserialize<WarehouseSnapshot>(
            body, Json)!;
    }

    [PostgresFact]
    public async Task WaitingCountSurvivesSeparateApiRequests()
    {
        var warehouse = await Read(
            await fixture.Client.PostAsJsonAsync(
                "/api/warehouses/",
                new
                {
                    name = "Persistent Waiting",
                    rows = 1,
                    columns = 4,
                    cells = new[]
                    {
                        new
                        {
                            position = new { row = 0, column = 2 },
                            type = "Pickup"
                        },
                        new
                        {
                            position = new { row = 0, column = 3 },
                            type = "Dropoff"
                        }
                    }
                }));

        // Moving robot.
        warehouse = await Read(
            await fixture.Client.PostAsJsonAsync(
                $"/api/warehouses/{warehouse.Id}/robots",
                new
                {
                    expectedRevision = warehouse.Revision,
                    position = new { row = 0, column = 0 },
                    battery = 100,
                    capacity = 5
                }));

        int movingId = Assert.Single(warehouse.Robots).Id;

        // Idle robot blocks the only corridor.
        warehouse = await Read(
            await fixture.Client.PostAsJsonAsync(
                $"/api/warehouses/{warehouse.Id}/robots",
                new
                {
                    expectedRevision = warehouse.Revision,
                    position = new { row = 0, column = 1 },
                    battery = 100,
                    capacity = 5
                }));

        warehouse = await Read(
            await fixture.Client.PostAsJsonAsync(
                $"/api/warehouses/{warehouse.Id}/tasks",
                new
                {
                    expectedRevision = warehouse.Revision,
                    pickup = new { row = 0, column = 2 },
                    dropoff = new { row = 0, column = 3 },
                    load = 1,
                    priority = 0
                }));

        var taskId = Assert.Single(warehouse.Tasks).Id;

        warehouse = await Read(
            await fixture.Client.PostAsJsonAsync(
                $"/api/warehouses/{warehouse.Id}/tasks/{taskId}/assign",
                new
                {
                    expectedRevision = warehouse.Revision,
                    robotId = movingId
                }));

        // Each tick is a separate HTTP request.
        for (int tick = 1; tick <= 3; tick++)
        {
            warehouse = await Read(
                await fixture.Client.PostAsJsonAsync(
                    $"/api/warehouses/{warehouse.Id}/ticks",
                    new
                    {
                        expectedRevision = warehouse.Revision
                    }));

            var robot = warehouse.Robots.Single(
                r => r.Id == movingId);

            Assert.Equal(tick, robot.WaitTicks);
            Assert.Equal(tick >= 3, robot.NeedsAttention);

            Assert.Equal(new Position(0, 0), robot.Position);
            Assert.Equal(100, robot.Battery);

            // Fetch fresh information from the API.
            var refreshed = await Read(
                await fixture.Client.GetAsync(
                    $"/api/warehouses/{warehouse.Id}"));

            Assert.Equal(
                tick,
                refreshed.Robots.Single(
                    r => r.Id == movingId).WaitTicks);
        }

        // Load the data using a new EF Core DbContext.
        await using var db = fixture.CreateContext();

        var stored = await db.Warehouses
            .Include(w => w.Robots)
            .SingleAsync(w => w.Id == warehouse.Id);

        var savedRobot = stored.Robots.Single(
            r => r.Id == movingId);

        Assert.Equal(3, savedRobot.WaitTicks);
    }
}
