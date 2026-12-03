
using Simulation.Models;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class RobotDeadlockDetectionTests
{
    private readonly SimulationAdapter algorithms = new();

    private (
        WarehouseModel Warehouse,
        int LeftRobotId,
        int RightRobotId)
        CreateOpposingRobots()
    {
        var warehouse = WarehouseModel.Create(
            "Opposing Robots", 1, 8);

        warehouse.SetCell(
            new Position(0, 5), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 6), CellType.Dropoff);

        warehouse.SetCell(
            new Position(0, 2), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 1), CellType.Dropoff);

        var leftRobot = warehouse.AddRobot(
            new Position(0, 3), 100, 5);

        var rightRobot = warehouse.AddRobot(
            new Position(0, 4), 100, 5);

        var rightTask = warehouse.AddTask(
            new Position(0, 5),
            new Position(0, 6),
            1, 1);

        var leftTask = warehouse.AddTask(
            new Position(0, 2),
            new Position(0, 1),
            1, 1);

        warehouse.Assign(
            rightTask.Id,
            leftRobot.Id,
            algorithms);

        warehouse.Assign(
            leftTask.Id,
            rightRobot.Id,
            algorithms);

        return (
            warehouse,
            leftRobot.Id,
            rightRobot.Id);
    }

    [Fact]
    public void DetectsTwoRobotsBlockingEachOther()
    {
        var scenario = CreateOpposingRobots();

        for (int i = 0; i < 3; i++)
        {
            scenario.Warehouse.AdvanceTick(algorithms);
        }

        var snapshot =
            WarehouseSnapshot.From(scenario.Warehouse);

        Assert.All(snapshot.Robots, robot =>
        {
            Assert.Equal(3, robot.WaitTicks);
            Assert.True(robot.NeedsAttention);
            Assert.True(robot.PossibleDeadlock);
        });

        Assert.Equal(
            new Position(0, 3),
            snapshot.Robots.Single(
                r => r.Id == scenario.LeftRobotId).Position);

        Assert.Equal(
            new Position(0, 4),
            snapshot.Robots.Single(
                r => r.Id == scenario.RightRobotId).Position);

        Assert.All(
            snapshot.Robots,
            robot => Assert.Equal(100, robot.Battery));
    }

    [Fact]
    public void DoesNotFlagCircularDeadlockBeforeThreshold()
    {
        var scenario = CreateOpposingRobots();

        for (int i = 0; i < 2; i++)
        {
            scenario.Warehouse.AdvanceTick(algorithms);
        }

        var snapshot =
            WarehouseSnapshot.From(scenario.Warehouse);

        Assert.All(snapshot.Robots, robot =>
        {
            Assert.Equal(2, robot.WaitTicks);
            Assert.False(robot.NeedsAttention);
            Assert.False(robot.PossibleDeadlock);
        });
    }

    [Fact]
    public void IdleBlockerDoesNotCreateCircularDeadlock()
    {
        var warehouse = WarehouseModel.Create(
            "Single Blocker", 1, 4);

        warehouse.SetCell(
            new Position(0, 2), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        var movingRobot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        warehouse.AddRobot(
            new Position(0, 1), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 2),
            new Position(0, 3),
            1, 0);

        warehouse.Assign(
            task.Id,
            movingRobot.Id,
            algorithms);

        for (int i = 0; i < 3; i++)
        {
            warehouse.AdvanceTick(algorithms);
        }

        var snapshot = WarehouseSnapshot.From(warehouse);

        var blocked = snapshot.Robots.Single(
            r => r.Id == movingRobot.Id);

        Assert.Equal(3, blocked.WaitTicks);
        Assert.True(blocked.NeedsAttention);

        // A blockage by an idle robot is not
        // a circular waiting dependency.
        Assert.False(blocked.PossibleDeadlock);

        Assert.All(
            snapshot.Robots,
            robot => Assert.False(robot.PossibleDeadlock));
    }
}
