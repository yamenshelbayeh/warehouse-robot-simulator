
using Simulation.Algorithms;
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class AutomaticWaitTrackingTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void BackendAutomaticallyCountsBlockedTicks()
    {
        var warehouse = WarehouseModel.Create(
            "Automatic Waiting", 1, 4);

        warehouse.SetCell(
            new Position(0, 2), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        var movingRobot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var blockingRobot = warehouse.AddRobot(
            new Position(0, 1), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 2),
            new Position(0, 3),
            1, 0);

        warehouse.Assign(
            task.Id,
            movingRobot.Id,
            algorithms);

        for (int tick = 1; tick <= 3; tick++)
        {
            warehouse.AdvanceTick(algorithms);

            Assert.Equal(
                tick, movingRobot.WaitTicks);

            Assert.Equal(
                0, blockingRobot.WaitTicks);

            Assert.Equal(
                new Position(0, 0),
                movingRobot.Position);

            Assert.Equal(
                100, movingRobot.Battery);
        }

        Assert.True(
            RobotWaitTracker.NeedsAttentionAfter(
                movingRobot.WaitTicks));
    }

    [Fact]
    public void CancellingTaskResetsWaitingCount()
    {
        var warehouse = WarehouseModel.Create(
            "Waiting Reset", 1, 4);

        warehouse.SetCell(
            new Position(0, 2), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        var robot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        warehouse.AddRobot(
            new Position(0, 1), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 2),
            new Position(0, 3),
            1, 0);

        warehouse.Assign(
            task.Id, robot.Id, algorithms);

        for (int i = 0; i < 3; i++)
        {
            warehouse.AdvanceTick(algorithms);
        }

        Assert.Equal(3, robot.WaitTicks);

        warehouse.CancelTask(task.Id);

        Assert.Equal(0, robot.WaitTicks);
        Assert.Equal(RobotState.Idle, robot.State);
        Assert.Equal(
            DeliveryStatus.Cancelled, task.Status);
    }

    [Fact]
    public void SuccessfulMovementDoesNotCountAsWaiting()
    {
        var warehouse = WarehouseModel.Create(
            "Normal Movement", 1, 4);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        var robot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 3),
            1, 0);

        warehouse.Assign(
            task.Id, robot.Id, algorithms);

        for (int i = 0; i < 6; i++)
        {
            warehouse.AdvanceTick(algorithms);

            Assert.Equal(0, robot.WaitTicks);
        }

        Assert.Equal(
            DeliveryStatus.Completed, task.Status);
    }
}