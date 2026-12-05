
using Simulation.Models;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Domain;

public static class DeliveryFailureHandler
{
    public static void FailTask(
        WarehouseModel warehouse,
        Guid taskId)
    {
        ArgumentNullException.ThrowIfNull(warehouse);

        var task = warehouse.Tasks
            .SingleOrDefault(t => t.Id == taskId)
            ?? throw new RuleViolation(
                "task_not_found",
                "Task does not belong to this warehouse.",
                404);

        // Only unfinished, non-cancelled deliveries
        // can transition to Failed.
        WarehouseModel.Require(
            task.Status is
                DeliveryStatus.Pending or
                DeliveryStatus.Assigned or
                DeliveryStatus.InProgress,
            "invalid_transition",
            "Only pending, assigned, or in-progress tasks can be marked as failed.");

        var assignment = warehouse.Assignments
            .SingleOrDefault(a =>
                a.TaskId == taskId && a.Active);

        if (assignment is not null)
        {
            var robot = warehouse.Robots.Single(
                r => r.Id == assignment.RobotId);

            // Stop the robot's current task.
            robot.State = RobotState.Idle;
            robot.WaitTicks = 0;

            // Do not discard cargo after pickup.
            // A robot still carrying an item is not
            // eligible for another assignment.
            assignment.Active = false;
            assignment.EndedAtTick = warehouse.Tick;
        }

        // Preserve the failed task in history.
        task.Status = DeliveryStatus.Failed;
    }
}
