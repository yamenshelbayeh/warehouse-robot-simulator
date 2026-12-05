
namespace Warehouse.Api.Domain;

// Defines the algorithms used by the backend.
public interface ISimulationAlgorithms
{
    IReadOnlyList<Position> FindPath(
        Warehouse warehouse,
        Position start,
        Position goal,
        IEnumerable<Position>? blocked = null);

    int? FindBestRobot(
        Warehouse warehouse,
        IEnumerable<WarehouseRobot> eligible,
        Position pickup);

    bool HasCollision(
        Position current,
        Position next,
        Position otherCurrent,
        Position otherNext);

    // NEW: Request one possible recovery movement.
    // The warehouse still performs the final
    // movement and collision-safety checks.
    (int RobotId, Position Target)? FindRecoveryMove(
        Warehouse warehouse)
        => null;
}

