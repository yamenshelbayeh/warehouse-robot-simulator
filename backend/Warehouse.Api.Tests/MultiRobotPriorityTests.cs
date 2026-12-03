
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class MultiRobotPriorityTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void ThreeRobotsCoordinateSafelyWithPriority()
    {
        // Create a warehouse.
        var warehouse = WarehouseModel.Create(
            "Robot Coordination", 3, 3);

        // Configure pickup and drop-off locations.
        warehouse.SetCell(
            new Position(1, 2), CellType.Pickup);
        warehouse.SetCell(
            new Position(2, 1), CellType.Pickup);
        warehouse.SetCell(
            new Position(2, 2), CellType.Dropoff);
        warehouse.SetCell(
            new Position(2, 0), CellType.Dropoff);

        // Add three robots.
        var low = warehouse.AddRobot(
            new Position(1, 0), 100, 5);

        var high = warehouse.AddRobot(
            new Position(0, 1), 100, 5);

        var idle = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        // Create tasks with different priorities.
        var lowTask = warehouse.AddTask(
            new Position(1, 2),
            new Position(2, 2), 1, 0);

        var highTask = warehouse.AddTask(
            new Position(2, 1),
            new Position(2, 0), 1, 10);

        warehouse.Assign(
            lowTask.Id, low.Id, algorithms);

        warehouse.Assign(
            highTask.Id, high.Id, algorithms);

        // Run first movement tick.
        warehouse.AdvanceTick(algorithms);

        // High-priority robot moves first.
        Assert.Equal(
            new Position(1, 1), high.Position);

        // Low-priority robot must wait.
        Assert.Equal(
            new Position(1, 0), low.Position);

        // Idle robot remains stationary.
        Assert.Equal(
            new Position(0, 0), idle.Position);

        // Waiting must not consume battery.
        Assert.Equal(100, low.Battery);
        Assert.Equal(99, high.Battery);
        Assert.Equal(100, idle.Battery);

        // Continue testing several simulation ticks.
        for (int tick = 2; tick <= 10; tick++)
        {
            var before = warehouse.Robots
                .ToDictionary(r => r.Id, r => r.Position);

            warehouse.AdvanceTick(algorithms);

            var robots = warehouse.Robots.ToArray();

            // No two robots may share a cell.
            Assert.Equal(
                robots.Length,
                robots.Select(r => r.Position)
                    .Distinct().Count());

            // Check every pair for collisions.
            for (int i = 0; i < robots.Length; i++)
            {
                for (int j = i + 1;
                     j < robots.Length; j++)
                {
                    Assert.False(
                        algorithms.HasCollision(
                            before[robots[i].Id],
                            robots[i].Position,
                            before[robots[j].Id],
                            robots[j].Position));
                }
            }

            // Every robot must have a reservation.
            Assert.Equal(
                robots.Length,
                warehouse.Reservations.Count);

            Assert.All(
                warehouse.Reservations,
                r => Assert.Equal(
                    warehouse.Tick, r.Tick));
        }
    }
}
