
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class IndividualRobotPathsTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void TwoRobotsFollowDifferentRoutesAroundObstacles()
    {
        // Create a warehouse with seven rows.
        var warehouse = WarehouseModel.Create(
            "Individual Robot Paths", 7, 6);

        // Separate the upper and lower areas.
        for (int col = 0; col < 6; col++)
        {
            warehouse.SetCell(
                new Position(3, col),
                CellType.Shelf);
        }

        // Add obstacles in both robot routes.
        warehouse.SetCell(
            new Position(1, 2), CellType.Shelf);

        warehouse.SetCell(
            new Position(5, 2), CellType.Shelf);

        // Configure pickup and delivery stations.
        warehouse.SetCell(
            new Position(1, 4), CellType.Pickup);

        warehouse.SetCell(
            new Position(1, 5), CellType.Dropoff);

        warehouse.SetCell(
            new Position(5, 4), CellType.Pickup);

        warehouse.SetCell(
            new Position(5, 5), CellType.Dropoff);

        // Add two robots in different areas.
        var upper = warehouse.AddRobot(
            new Position(1, 0), 100, 5);

        var lower = warehouse.AddRobot(
            new Position(5, 0), 100, 5);

        // Give each robot a different delivery.
        var task1 = warehouse.AddTask(
            new Position(1, 4),
            new Position(1, 5), 1, 0);

        var task2 = warehouse.AddTask(
            new Position(5, 4),
            new Position(5, 5), 1, 0);

        warehouse.Assign(
            task1.Id, upper.Id, algorithms);

        warehouse.Assign(
            task2.Id, lower.Id, algorithms);

        bool upperUsedDetour = false;
        bool lowerUsedDetour = false;

        // Advance the simulation.
        for (int tick = 0; tick < 16; tick++)
        {
            var upperBefore = upper.Position;
            var lowerBefore = lower.Position;

            warehouse.AdvanceTick(algorithms);

            // Detect movement away from blocked rows.
            if (upper.Position.Row != 1)
                upperUsedDetour = true;

            if (lower.Position.Row != 5)
                lowerUsedDetour = true;

            // Robots must stay in their own areas.
            Assert.InRange(upper.Position.Row, 0, 2);
            Assert.InRange(lower.Position.Row, 4, 6);

            // Robots cannot share a cell.
            Assert.NotEqual(
                upper.Position, lower.Position);

            // Robots cannot collide or swap positions.
            Assert.False(algorithms.HasCollision(
                upperBefore, upper.Position,
                lowerBefore, lower.Position));

            // Robots move at most one cell per tick.
            Assert.InRange(
                Manhattan(upperBefore, upper.Position),
                0, 1);

            Assert.InRange(
                Manhattan(lowerBefore, lower.Position),
                0, 1);

            // Both robots must have reservations.
            Assert.Equal(2, warehouse.Reservations.Count);
        }

        // Both robots must have avoided their shelves.
        Assert.True(upperUsedDetour);
        Assert.True(lowerUsedDetour);

        // Both deliveries should be completed.
        Assert.Equal(
            DeliveryStatus.Completed, task1.Status);

        Assert.Equal(
            DeliveryStatus.Completed, task2.Status);

        // Both robots finish at their destinations.
        Assert.Equal(
            new Position(1, 5), upper.Position);

        Assert.Equal(
            new Position(5, 5), lower.Position);

        // Completed robots return to idle.
        Assert.Equal(RobotState.Idle, upper.State);
        Assert.Equal(RobotState.Idle, lower.State);
    }

    private static int Manhattan(Position a, Position b)
    {
        return Math.Abs(a.Row - b.Row)
             + Math.Abs(a.Column - b.Column);
    }
}
