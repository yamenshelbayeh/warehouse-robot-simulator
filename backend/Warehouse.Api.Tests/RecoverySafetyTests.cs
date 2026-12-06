using Simulation.Models;
using Warehouse.Api.Domain;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Tests;

public sealed class RecoverySafetyTests
{
    [Theory]
    [InlineData(-1, 1)] // Outside the grid.
    [InlineData(3, 1)]
    [InlineData(1, -1)]
    [InlineData(1, 4)]
    [InlineData(2, 0)]  // Diagonal.
    [InlineData(0, 1)]  // Shelf.
    [InlineData(1, 2)]  // Occupied.
    public void UnsafeRecoveryProposalLeavesRobotAndReservationInPlace(int row, int column)
    {
        var warehouse = WarehouseModel.Create("Blocked delivery", 3, 4);
        for (var c = 0; c < 4; c++)
        {
            warehouse.SetCell(new(0, c), CellType.Shelf);
            warehouse.SetCell(new(2, c), CellType.Shelf);
        }
        warehouse.SetCell(new(2, 0), CellType.Empty);
        warehouse.SetCell(new(1, 3), CellType.Pickup);
        warehouse.SetCell(new(1, 0), CellType.Dropoff);
        var robot = warehouse.AddRobot(new(1, 1), 100, 5);
        var blocker = warehouse.AddRobot(new(1, 2), 100, 5);
        var task = warehouse.AddTask(new(1, 3), new(1, 0), 1, 0);
        var algorithms = new ProposedRecovery(robot.Id, new(row, column));
        warehouse.Assign(task.Id, robot.Id, algorithms);
        for (var tick = 0; tick < RobotWaitThreshold; tick++) warehouse.AdvanceTick(algorithms);
        Assert.Equal(0, algorithms.RecoveryRequests);

        warehouse.AdvanceTick(algorithms);

        Assert.Equal(1, algorithms.RecoveryRequests);
        Assert.Equal(new Position(1, 1), robot.Position);
        Assert.Equal(new Position(1, 2), blocker.Position);
        Assert.Equal(100, robot.Battery);
        Assert.Equal(4, robot.WaitTicks);
        Assert.Equal(DeliveryStatus.Assigned, task.Status);
        Assert.Equal(2, warehouse.Reservations.Count);
        Assert.All(warehouse.Reservations, reservation =>
        {
            Assert.Equal(warehouse.Tick, reservation.Tick);
            Assert.Equal((reservation.FromRow, reservation.FromColumn), (reservation.Row, reservation.Column));
        });
    }

    private const int RobotWaitThreshold = Simulation.Algorithms.RobotWaitTracker.DefaultWaitThreshold;

    private sealed class ProposedRecovery(int robotId, Position target) : ISimulationAlgorithms
    {
        private readonly SimulationAdapter adapter = new();
        public int RecoveryRequests { get; private set; }

        public IReadOnlyList<Position> FindPath(WarehouseModel warehouse, Position start, Position goal,
            IEnumerable<Position>? blocked = null) => adapter.FindPath(warehouse, start, goal, blocked);

        public int? FindBestRobot(WarehouseModel warehouse, IEnumerable<WarehouseRobot> eligible, Position pickup)
            => adapter.FindBestRobot(warehouse, eligible, pickup);

        public bool HasCollision(Position current, Position next, Position otherCurrent, Position otherNext)
            => adapter.HasCollision(current, next, otherCurrent, otherNext);

        public (int RobotId, Position Target)? FindRecoveryMove(WarehouseModel warehouse)
        {
            RecoveryRequests++;
            return (robotId, target);
        }
    }
}
