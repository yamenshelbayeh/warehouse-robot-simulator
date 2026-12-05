
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class MultiRobotCoordinationTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void TwoRobotsCompleteDeliveriesWithoutCollisions()
    {
        // Create a warehouse with three rows.
        var warehouse = WarehouseModel.Create(
            "Parallel Deliveries", 3, 5);

        // Configure two separate delivery routes.
        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);
        warehouse.SetCell(
            new Position(0, 4), CellType.Dropoff);

        warehouse.SetCell(
            new Position(2, 3), CellType.Pickup);
        warehouse.SetCell(
            new Position(2, 0), CellType.Dropoff);

        // Add two robots.
        var robot1 = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var robot2 = warehouse.AddRobot(
            new Position(2, 4), 100, 5);

        // Create two delivery tasks.
        var task1 = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 4), 1, 0);

        var task2 = warehouse.AddTask(
            new Position(2, 3),
            new Position(2, 0), 1, 5);

        // Assign one task to each robot.
        warehouse.Assign(
            task1.Id, robot1.Id, algorithms);

        warehouse.Assign(
            task2.Id, robot2.Id, algorithms);

        // Both robots advance during each tick.
        for (int tick = 1; tick <= 6; tick++)
        {
            var previous1 = robot1.Position;
            var previous2 = robot2.Position;

            warehouse.AdvanceTick(algorithms);

            // Both robots must occupy separate cells.
            Assert.NotEqual(
                robot1.Position, robot2.Position);

            // Neither robot should collide or swap.
            Assert.False(algorithms.HasCollision(
                previous1, robot1.Position,
                previous2, robot2.Position));

            // Robots move at most one cell per tick.
            Assert.InRange(
                Manhattan(previous1, robot1.Position),
                0, 1);

            Assert.InRange(
                Manhattan(previous2, robot2.Position),
                0, 1);

            // Each robot has a movement reservation.
            Assert.Equal(2, warehouse.Reservations.Count);
            Assert.Equal((long)tick, warehouse.Tick);
        }

        // Both deliveries should be completed.
        Assert.Equal(
            DeliveryStatus.Completed, task1.Status);

        Assert.Equal(
            DeliveryStatus.Completed, task2.Status);

        Assert.Equal(RobotState.Idle, robot1.State);
        Assert.Equal(RobotState.Idle, robot2.State);

        Assert.Equal(
            new Position(0, 4), robot1.Position);

        Assert.Equal(
            new Position(2, 0), robot2.Position);
    }

    private static int Manhattan(Position a, Position b)
    {
        return Math.Abs(a.Row - b.Row)
             + Math.Abs(a.Column - b.Column);
    }
}
