
using Simulation.Algorithms;
using Simulation.Models;
using Warehouse.Api.Domain;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Integration;

public static class DeliveryPriorityDispatcher
{
    public static TaskAssignment AssignNext(
        WarehouseModel warehouse,
        ISimulationAlgorithms algorithms)
    {
        ArgumentNullException.ThrowIfNull(warehouse);
        ArgumentNullException.ThrowIfNull(algorithms);

        var candidates =
            new List<DeliveryTaskCandidate>();

        var busyRobotIds = warehouse.Assignments
            .Where(a => a.Active)
            .Select(a => a.RobotId)
            .ToHashSet();

        var availableRobots = warehouse.Robots
            .Where(r =>
                r.Enabled &&
                r.State == RobotState.Idle &&
                !r.CarryingItem &&
                !busyRobotIds.Contains(r.Id))
            .ToArray();

        foreach (var task in warehouse.Tasks
            .Where(t => t.Status == DeliveryStatus.Pending))
        {
            // A delivery must have a valid route
            // from pickup to dropoff.
            var deliveryPath = algorithms.FindPath(
                warehouse,
                task.Pickup,
                task.Dropoff);

            if (deliveryPath.Count == 0)
            {
                continue;
            }

            int? shortestPickupDistance = null;

            foreach (var robot in availableRobots)
            {
                if (robot.Capacity < task.Load)
                {
                    continue;
                }

                var pickupPath = algorithms.FindPath(
                    warehouse,
                    robot.Position,
                    task.Pickup);

                if (pickupPath.Count == 0)
                {
                    continue;
                }

                int pickupDistance =
                    pickupPath.Count - 1;

                int deliveryDistance =
                    deliveryPath.Count - 1;

                int requiredBattery =
                    pickupDistance +
                    deliveryDistance +
                    WarehouseModel.BatteryReserve;

                if (robot.Battery < requiredBattery)
                {
                    continue;
                }

                if (!shortestPickupDistance.HasValue ||
                    pickupDistance <
                        shortestPickupDistance.Value)
                {
                    shortestPickupDistance =
                        pickupDistance;
                }
            }

            // Ignore tasks no robot can currently perform.
            if (shortestPickupDistance.HasValue)
            {
                candidates.Add(
                    new DeliveryTaskCandidate(
                        task.Id,
                        task.Priority,
                        shortestPickupDistance.Value));
            }
        }

        // Reuse Erfan's priority scheduling algorithm.
        var selected =
            DeliveryTaskScheduler.OrderPendingTasks(
                candidates)
                .FirstOrDefault();

        if (selected is null)
        {
            throw new RuleViolation(
                "no_eligible_task",
                "No pending delivery currently has an eligible robot.");
        }

        // Reuse the backend's existing assignment rules.
        return warehouse.Assign(
            selected.TaskId,
            null,
            algorithms);
    }
}
