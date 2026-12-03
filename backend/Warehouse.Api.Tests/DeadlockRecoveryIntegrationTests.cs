
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class DeadlockRecoveryIntegrationTests
{
    private readonly SimulationAdapter algorithms = new();

    private static (
        WarehouseModel Warehouse,
        WarehouseRobot Left,
        WarehouseRobot Right,
        DeliveryTask LeftTask,
        DeliveryTask RightTask)
        CreateScenario(bool hasPocket)
    {
        var warehouse = WarehouseModel.Create(
            "Recovery Test", 3, 6);

        // Only the middle row is a corridor.
        for (int column = 0; column < 6; column++)
        {
            warehouse.SetCell(
                new Position(0, column), CellType.Shelf);

            warehouse.SetCell(
                new Position(2, column), CellType.Shelf);
        }

        // Optional free pocket below Robot 2.
        if (hasPocket)
        {
            warehouse.SetCell(
                new Position(2, 3), CellType.Empty);
        }

        warehouse.SetCell(
            new Position(1, 5), CellType.Pickup);

        warehouse.SetCell(
            new Position(1, 4), CellType.Dropoff);

        warehouse.SetCell(
            new Position(1, 0), CellType.Pickup);

        warehouse.SetCell(
            new Position(1, 1), CellType.Dropoff);

        var left = warehouse.AddRobot(
            new Position(1, 2), 100, 5);

        var right = warehouse.AddRobot(
            new Position(1, 3), 100, 5);

        var leftTask = warehouse.AddTask(
            new Position(1, 5),
            new Position(1, 4),
            1, 1);

        var rightTask = warehouse.AddTask(
            new Position(1, 0),
            new Position(1, 1),
            1, 1);

        warehouse.Assign(
            leftTask.Id, left.Id,
            new SimulationAdapter());

        warehouse.Assign(
            rightTask.Id, right.Id,
            new SimulationAdapter());

        return (
            warehouse,
            left,
            right,
            leftTask,
            rightTask);
    }

    [Fact]
    public void RobotsUseSidePocketAndCompleteDeliveries()
    {
        var scenario = CreateScenario(
            hasPocket: true);

        bool usedSidePocket = false;

        for (int i = 0; i < 20; i++)
        {
            var previousLeft = scenario.Left.Position;
            var previousRight = scenario.Right.Position;

            scenario.Warehouse.AdvanceTick(algorithms);

            if (scenario.Right.Position ==
                new Position(2, 3))
            {
                usedSidePocket = true;
            }

            // Robots must never occupy the same cell.
            Assert.NotEqual(
                scenario.Left.Position,
                scenario.Right.Position);

            // Robots cannot swap positions.
            Assert.False(
                algorithms.HasCollision(
                    previousLeft,
                    scenario.Left.Position,
                    previousRight,
                    scenario.Right.Position));

            // Every move is at most one cell.
            foreach (var (before, after) in new[]
            {
                (previousLeft, scenario.Left.Position),
                (previousRight, scenario.Right.Position)
            })
            {
                int distance =
                    Math.Abs(after.Row - before.Row) +
                    Math.Abs(after.Column - before.Column);

                Assert.InRange(distance, 0, 1);
            }

            // Reservation tracking remains active.
            Assert.Equal(
                2,
                scenario.Warehouse.Reservations.Count);

            Assert.All(
                scenario.Warehouse.Reservations,
                r => Assert.Equal(
                    scenario.Warehouse.Tick, r.Tick));

            // Battery reserve is preserved.
            Assert.True(
                scenario.Left.Battery >= 10);

            Assert.True(
                scenario.Right.Battery >= 10);
        }

        Assert.True(
            usedSidePocket,
            "Robot 2 should use the recovery pocket.");

        Assert.Equal(
            DeliveryStatus.Completed,
            scenario.LeftTask.Status);

        Assert.Equal(
            DeliveryStatus.Completed,
            scenario.RightTask.Status);

        Assert.Equal(
            RobotState.Idle,
            scenario.Left.State);

        Assert.Equal(
            RobotState.Idle,
            scenario.Right.State);
    }

    [Fact]
    public void NoSafePocketMeansRobotsKeepWaiting()
    {
        var scenario = CreateScenario(
            hasPocket: false);

        for (int i = 0; i < 8; i++)
        {
            scenario.Warehouse.AdvanceTick(algorithms);

            Assert.Equal(
                new Position(1, 2),
                scenario.Left.Position);

            Assert.Equal(
                new Position(1, 3),
                scenario.Right.Position);
        }

        Assert.Equal(
            100, scenario.Left.Battery);

        Assert.Equal(
            100, scenario.Right.Battery);

        Assert.True(
            scenario.Left.WaitTicks >= 3);

        Assert.True(
            scenario.Right.WaitTicks >= 3);
    }

    [Fact]
    public void RecoveryDoesNotStartBeforeWaitingThreshold()
    {
        var scenario = CreateScenario(
            hasPocket: true);

        for (int i = 0; i < 3; i++)
        {
            scenario.Warehouse.AdvanceTick(algorithms);
        }

        Assert.Equal(
            new Position(1, 2),
            scenario.Left.Position);

        Assert.Equal(
            new Position(1, 3),
            scenario.Right.Position);

        Assert.Equal(3, scenario.Left.WaitTicks);
        Assert.Equal(3, scenario.Right.WaitTicks);

        // Recovery can first be proposed on tick 4.
        scenario.Warehouse.AdvanceTick(algorithms);

        Assert.Equal(
            new Position(2, 3),
            scenario.Right.Position);
    }
}
