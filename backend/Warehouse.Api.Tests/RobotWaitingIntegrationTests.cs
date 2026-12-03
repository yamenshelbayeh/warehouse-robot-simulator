
using Simulation.Algorithms;
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class RobotWaitingIntegrationTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void BlockedRobotIsDetectedAfterThreeTicks()
    {
        // Create a narrow warehouse corridor.
        var warehouse = WarehouseModel.Create(
            "Blocked Corridor", 1, 4);

        warehouse.SetCell(
            new Position(0, 2), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        // Robot 1 must move to the pickup station.
        var movingRobot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        // Robot 2 blocks the only available route.
        var blockingRobot = warehouse.AddRobot(
            new Position(0, 1), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 2),
            new Position(0, 3), 1, 0);

        warehouse.Assign(
            task.Id, movingRobot.Id, algorithms);

        var tracker = new RobotWaitTracker(
            waitThreshold: 3);

        // Simulate three consecutive ticks.
        for (int tick = 1; tick <= 3; tick++)
        {
            var previousPosition = movingRobot.Position;

            warehouse.AdvanceTick(algorithms);

            bool moved =
                movingRobot.Position != previousPosition;

            bool tryingToMove =
                movingRobot.State ==
                    RobotState.MovingToPickup ||
                movingRobot.State ==
                    RobotState.MovingToDropoff;

            // Record the result of the backend tick.
            tracker.RecordTick(
                movingRobot.Id,
                tryingToMove,
                moved);

            // The moving robot must stay in place.
            Assert.Equal(
                new Position(0, 0),
                movingRobot.Position);

            // The blocking robot stays in place.
            Assert.Equal(
                new Position(0, 1),
                blockingRobot.Position);

            // Waiting must not consume battery.
            Assert.Equal(100, movingRobot.Battery);

            // Both robots have reservations.
            Assert.Equal(
                2, warehouse.Reservations.Count);
        }

        // Three consecutive waits have been recorded.
        Assert.Equal(
            3,
            tracker.GetWaitCount(movingRobot.Id));

        // The robot is now flagged for attention.
        Assert.True(
            tracker.NeedsAttention(movingRobot.Id));

        // The delivery remains assigned, not completed.
        Assert.Equal(
            DeliveryStatus.Assigned,
            task.Status);
    }
}
