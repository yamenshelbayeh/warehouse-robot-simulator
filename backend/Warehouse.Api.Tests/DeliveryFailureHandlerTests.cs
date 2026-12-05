
using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;
using Xunit;

namespace Warehouse.Api.Tests;

public sealed class DeliveryFailureHandlerTests
{
    private readonly SimulationAdapter algorithms = new();

    [Fact]
    public void FailingBlockedTaskClearsWaitingAlertButPreservesCargo()
    {
        var scenario = CreateScenario();
        scenario.Warehouse.Assign(scenario.Task.Id, scenario.Robot.Id, algorithms);
        scenario.Warehouse.AddRobot(new Position(0, 2), 100, 5);
        for (var i = 0; i < 5; i++) scenario.Warehouse.AdvanceTick(algorithms);
        Assert.True(scenario.Robot.WaitTicks > 0);
        Assert.True(scenario.Robot.CarryingItem);
        DeliveryFailureHandler.FailTask(scenario.Warehouse, scenario.Task.Id);
        Assert.Equal(0, scenario.Robot.WaitTicks);
        Assert.Equal(RobotState.Idle, scenario.Robot.State);
        Assert.True(scenario.Robot.CarryingItem);
    }

    private static (
        WarehouseModel Warehouse,
        WarehouseRobot Robot,
        DeliveryTask Task) CreateScenario()
    {
        var warehouse = WarehouseModel.Create(
            "Failure Test", 1, 4);

        warehouse.SetCell(
            new Position(0, 1), CellType.Pickup);

        warehouse.SetCell(
            new Position(0, 3), CellType.Dropoff);

        var robot = warehouse.AddRobot(
            new Position(0, 0), 100, 5);

        var task = warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 3),
            1, 5);

        return (warehouse, robot, task);
    }

    [Fact]
    public void PendingTaskCanBeMarkedFailed()
    {
        var scenario = CreateScenario();

        DeliveryFailureHandler.FailTask(
            scenario.Warehouse,
            scenario.Task.Id);

        Assert.Equal(
            DeliveryStatus.Failed,
            scenario.Task.Status);

        Assert.Empty(scenario.Warehouse.Assignments);

        Assert.Equal(
            RobotState.Idle,
            scenario.Robot.State);
    }

    [Fact]
    public void FailingAssignedTaskReleasesRobot()
    {
        var scenario = CreateScenario();

        var assignment = scenario.Warehouse.Assign(
            scenario.Task.Id,
            scenario.Robot.Id,
            algorithms);

        DeliveryFailureHandler.FailTask(
            scenario.Warehouse,
            scenario.Task.Id);

        Assert.Equal(
            DeliveryStatus.Failed,
            scenario.Task.Status);

        Assert.False(assignment.Active);

        Assert.Equal(
            scenario.Warehouse.Tick,
            assignment.EndedAtTick);

        Assert.Equal(
            RobotState.Idle,
            scenario.Robot.State);

        Assert.False(scenario.Robot.CarryingItem);
    }

    [Fact]
    public void InProgressFailurePreservesCarriedCargo()
    {
        var scenario = CreateScenario();

        var assignment = scenario.Warehouse.Assign(
            scenario.Task.Id,
            scenario.Robot.Id,
            algorithms);

        // Arrive at pickup, then collect package.
        scenario.Warehouse.AdvanceTick(algorithms);
        scenario.Warehouse.AdvanceTick(algorithms);

        Assert.Equal(
            DeliveryStatus.InProgress,
            scenario.Task.Status);

        Assert.True(scenario.Robot.CarryingItem);

        DeliveryFailureHandler.FailTask(
            scenario.Warehouse,
            scenario.Task.Id);

        Assert.Equal(
            DeliveryStatus.Failed,
            scenario.Task.Status);

        Assert.False(assignment.Active);
        Assert.Equal(
            RobotState.Idle,
            scenario.Robot.State);

        // Cargo is not silently discarded.
        Assert.True(scenario.Robot.CarryingItem);

        // A robot carrying failed cargo must not
        // be assigned another delivery.
        var next = scenario.Warehouse.AddTask(
            new Position(0, 1),
            new Position(0, 3),
            1, 1);

        var error = Assert.Throws<RuleViolation>(() =>
            scenario.Warehouse.Assign(
                next.Id,
                scenario.Robot.Id,
                algorithms));

        Assert.Equal(
            "robot_ineligible",
            error.Code);
    }

    [Fact]
    public void CompletedTaskCannotBeFailed()
    {
        var scenario = CreateScenario();

        scenario.Warehouse.Assign(
            scenario.Task.Id,
            scenario.Robot.Id,
            algorithms);

        for (int i = 0; i < 6; i++)
        {
            scenario.Warehouse.AdvanceTick(algorithms);
        }

        Assert.Equal(
            DeliveryStatus.Completed,
            scenario.Task.Status);

        var error = Assert.Throws<RuleViolation>(() =>
            DeliveryFailureHandler.FailTask(
                scenario.Warehouse,
                scenario.Task.Id));

        Assert.Equal(
            "invalid_transition",
            error.Code);

        Assert.Equal(
            DeliveryStatus.Completed,
            scenario.Task.Status);
    }

    [Fact]
    public void CancelledTaskCannotBeFailed()
    {
        var scenario = CreateScenario();

        scenario.Warehouse.CancelTask(
            scenario.Task.Id);

        var error = Assert.Throws<RuleViolation>(() =>
            DeliveryFailureHandler.FailTask(
                scenario.Warehouse,
                scenario.Task.Id));

        Assert.Equal(
            "invalid_transition",
            error.Code);
    }

    [Fact]
    public void FailedTaskCannotBeAssignedAgain()
    {
        var scenario = CreateScenario();

        DeliveryFailureHandler.FailTask(
            scenario.Warehouse,
            scenario.Task.Id);

        var error = Assert.Throws<RuleViolation>(() =>
            scenario.Warehouse.Assign(
                scenario.Task.Id,
                scenario.Robot.Id,
                algorithms));

        Assert.Equal(
            "task_not_pending",
            error.Code);
    }

    [Fact]
    public void UnknownTaskReturnsNotFound()
    {
        var scenario = CreateScenario();

        var error = Assert.Throws<RuleViolation>(() =>
            DeliveryFailureHandler.FailTask(
                scenario.Warehouse,
                Guid.NewGuid()));

        Assert.Equal(
            "task_not_found",
            error.Code);

        Assert.Equal(404, error.Status);
    }
}
