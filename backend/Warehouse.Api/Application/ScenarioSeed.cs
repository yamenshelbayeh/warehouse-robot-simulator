using Simulation.Models;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Application;

internal sealed record ScenarioSeed(int Rows, int Columns, CellInput[] Cells,
    ScenarioRobot[] Robots, ScenarioDelivery[] Deliveries)
{
    public static ScenarioSeed Capture(WarehouseModel warehouse)
    {
        var assignedRobots = warehouse.Assignments.Where(assignment => assignment.Active)
            .ToDictionary(assignment => assignment.TaskId, assignment => assignment.RobotId);
        return new ScenarioSeed(warehouse.Rows, warehouse.Columns,
            warehouse.Cells.Where(cell => cell.Type != CellType.Empty)
                .Select(cell => new CellInput(cell.Position, cell.Type)).ToArray(),
            warehouse.Robots.OrderBy(robot => robot.Id)
                .Select(robot => new ScenarioRobot(robot.Id, robot.Position, robot.Battery, robot.Capacity, robot.Enabled))
                .ToArray(),
            warehouse.Tasks.Where(task => task.Status is DeliveryStatus.Pending or DeliveryStatus.Assigned)
                .Select(task => new ScenarioDelivery(task.Pickup, task.Dropoff, task.Load, task.Priority,
                    assignedRobots.TryGetValue(task.Id, out var robotId) ? robotId : null))
                .ToArray());
    }

    public WarehouseModel Start(string name, ISimulationAlgorithms algorithms)
    {
        var warehouse = WarehouseModel.Create(name, Rows, Columns);
        foreach (var cell in Cells) warehouse.SetCell(cell.Position, cell.Type);
        var robots = new Dictionary<int, int>();
        foreach (var initial in Robots)
        {
            var robot = warehouse.AddRobot(initial.Position, initial.Battery, initial.Capacity);
            robots.Add(initial.Id, robot.Id);
            warehouse.SetRobotEnabled(robot.Id, initial.Enabled);
        }
        foreach (var initial in Deliveries)
        {
            var task = warehouse.AddTask(initial.Pickup, initial.Dropoff, initial.Load, initial.Priority);
            if (initial.RobotId is int robotId)
                warehouse.Assign(task.Id, robots[robotId], algorithms);
        }
        return warehouse;
    }
}

internal sealed record ScenarioRobot(int Id, Position Position, int Battery, int Capacity, bool Enabled);
internal sealed record ScenarioDelivery(Position Pickup, Position Dropoff, int Load, int Priority, int? RobotId);
