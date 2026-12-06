
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class DeliveryPriorityDispatcherTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void HigherPriorityDeliveryIsAssignedFirst()
    {
        var warehouse = WarehouseModel.Create(
            "Priority Test", 1, 8);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 2), CellType.Dropoff);

        warehouse.SetCell(
            new Position(0, 6), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 7), CellType.Dropoff);

        var robot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var low = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 2),
            1, 1);

        var high = warehouse.AddTask(
            new Position(0, 6),
            new Position(0, 7),
            1, 10);

        var assignment =
            DeliveryPriorityDispatcher.AssignNext(
                warehouse, algorithms);

        Assert.Equal(high.Id, assignment.TaskId);
        Assert.Equal(robot.Id, assignment.RobotId);

        Assert.Equal(
            DeliveryStatus.Assigned, high.Status);

        Assert.Equal(
            DeliveryStatus.Pending, low.Status);
    }

    [Fact]
    public void ShorterPickupDistanceBreaksPriorityTie()
    {
        var warehouse = WarehouseModel.Create(
            "Distance Test", 1, 8);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 2), CellType.Dropoff);

        warehouse.SetCell(
            new Position(0, 5), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 6), CellType.Dropoff);

        warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var far = warehouse.AddTask(
            new Position(0, 5),
            new Position(0, 6),
            1, 5);

        var near = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 2),
            1, 5);

        var assignment =
            DeliveryPriorityDispatcher.AssignNext(
                warehouse, algorithms);

        Assert.Equal(
            near.Id, assignment.TaskId);

        Assert.Equal(
            DeliveryStatus.Pending, far.Status);
    }

    [Fact]
    public void UnreachableHighPriorityTaskIsSkipped()
    {
        var warehouse = WarehouseModel.Create(
            "Unreachable Test", 1, 7);

        warehouse.SetCell(
            new Position(0, 3), CellType.Shelf);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 2), CellType.Dropoff);

        warehouse.SetCell(
            new Position(0, 5), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 6), CellType.Dropoff);

        warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var high = warehouse.AddTask(
            new Position(0, 5),
            new Position(0, 6),
            1, 10);

        var low = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 2),
            1, 2);

        var assignment =
            DeliveryPriorityDispatcher.AssignNext(
                warehouse, algorithms);

        Assert.Equal(low.Id, assignment.TaskId);

        Assert.Equal(
            DeliveryStatus.Pending, high.Status);
    }

    [Fact]
    public void NoAvailableRobotLeavesTasksUnchanged()
    {
        var warehouse = WarehouseModel.Create(
            "No Robot Test", 1, 4);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        // Battery is too low for the task
        // plus the required reserve.
        warehouse.AddRobot(
            new Position(0, 0), 10, 5);

        var task = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 3),
            1, 5);

        var error = Assert.Throws<RuleViolation>(
            () => DeliveryPriorityDispatcher.AssignNext(
                warehouse, algorithms));

        Assert.Equal(
            "no_eligible_task", error.Code);

        Assert.Empty(warehouse.Assignments);

        Assert.Equal(
            DeliveryStatus.Pending, task.Status);
    }

    [Fact]
    public void DispatcherSkipsReachablePickupWhenItsDropoffIsCutOff()
    {
        var warehouse = WarehouseModel.Create("Disconnected dropoff", 1, 6);
        warehouse.SetCell(new(0, 1), CellType.Pickup);
        warehouse.SetCell(new(0, 2), CellType.Dropoff);
        warehouse.SetCell(new(0, 3), CellType.Shelf);
        warehouse.SetCell(new(0, 5), CellType.Dropoff);
        var robot = warehouse.AddRobot(new(0, 0), 100, 5);
        var blocked = warehouse.AddTask(new(0, 1), new(0, 5), 1, 10);
        var reachable = warehouse.AddTask(new(0, 1), new(0, 2), 1, 0);

        var assigned = DeliveryPriorityDispatcher.AssignNext(warehouse, algorithms);

        Assert.Equal((reachable.Id, robot.Id), (assigned.TaskId, assigned.RobotId));
        Assert.Equal(DeliveryStatus.Pending, blocked.Status);
        Assert.Equal(DeliveryStatus.Assigned, reachable.Status);
    }

    [Fact]
    public void NoPendingTasksReturnsHelpfulError()
    {
        var warehouse = WarehouseModel.Create(
            "Empty Queue", 2, 2);

        warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var error = Assert.Throws<RuleViolation>(
            () => DeliveryPriorityDispatcher.AssignNext(
                warehouse, algorithms));

        Assert.Equal(
            "no_eligible_task", error.Code);

        Assert.Empty(warehouse.Assignments);
    }
}
