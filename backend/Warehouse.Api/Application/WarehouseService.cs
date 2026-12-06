using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Warehouse.Api.Contracts;
using Warehouse.Api.Domain;
using Warehouse.Api.Persistence;
using Warehouse.Api.Integration;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Application;

public sealed class WarehouseService(WarehouseDbContext db, ISimulationAlgorithms algorithms)
{
    private static readonly JsonSerializerOptions SeedJson = new(JsonSerializerDefaults.Web);

    private IQueryable<WarehouseModel> AggregateQuery => db.Warehouses
        .Include(w => w.Cells).Include(w => w.Robots).Include(w => w.Tasks)
        .Include(w => w.Assignments).Include(w => w.Reservations).AsSplitQuery();

    public async Task<WarehouseSnapshot> CreateAsync(CreateWarehouseRequest request, CancellationToken ct)
    {
        var warehouse = WarehouseModel.Create(request.Name, request.Rows, request.Columns);
        WarehouseModel.Require(request.Cells is null || request.Cells.All(c => c is not null),
            "invalid_cell", "Cell entries cannot be null.", 400);
        WarehouseModel.Require(request.Cells is null ||
            request.Cells.Select(c => c.Position).Distinct().Count() == request.Cells.Count,
            "duplicate_cell", "Each cell may be specified only once.", 400);
        foreach (var cell in request.Cells ?? []) warehouse.SetCell(cell.Position, cell.Type);
        WarehouseModel.Require(request.Robots is null || request.Robots.All(r => r is not null),
            "invalid_robot", "Robot entries cannot be null.", 400);
        WarehouseModel.Require(request.Tasks is null || request.Tasks.All(t => t is not null),
            "invalid_task", "Task entries cannot be null.", 400);
        foreach (var robot in request.Robots ?? [])
            warehouse.AddRobot(robot.Position, robot.Battery, robot.Capacity);
        foreach (var task in request.Tasks ?? [])
            warehouse.AddTask(task.Pickup, task.Dropoff, task.Load, task.Priority);
        // Validate the entire initial scenario before saving anything. If assignment
        // is requested, all initial tasks must be assignable or creation rolls back.
        if (request.AssignTasks)
            foreach (var _ in request.Tasks ?? [])
                DeliveryPriorityDispatcher.AssignNext(warehouse, algorithms);
        db.Warehouses.Add(warehouse);
        if (request.AssignTasks && warehouse.Assignments.Count > 0) CaptureSeed(warehouse);
        await db.SaveChangesAsync(ct);
        return Snapshot(warehouse);
    }

    public async Task<WarehouseSnapshot> GetAsync(Guid id, CancellationToken ct)
    {
        // Split queries must see a single consistent snapshot across all collections.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var warehouse = await LoadAsync(id, ct);
        var result = Snapshot(warehouse);
        await transaction.CommitAsync(ct);
        return result;
    }

    public async Task<WarehouseSnapshot> MutateAsync(Guid id, long? expectedRevision,
        Action<WarehouseModel> command, CancellationToken ct, bool advancing = false)
    {
        WarehouseModel.Require(expectedRevision.HasValue, "revision_required", "Supply expectedRevision from the latest response.", 400);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var warehouse = await LoadAsync(id, ct);
        warehouse.CheckRevision(expectedRevision!.Value);
        if (advancing && CanCapture(warehouse) && Seed(warehouse) is null)
            CaptureSeed(warehouse);
        command(warehouse);
        warehouse.CommitRevision();
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Snapshot(warehouse);
    }

    public async Task<AssignmentOptions> GetAssignmentOptionsAsync(Guid id, Guid taskId, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var warehouse = await LoadAsync(id, ct);
        var result = new AssignmentOptions(warehouse.Revision, warehouse.EligibleRobotIds(taskId, algorithms));
        await transaction.CommitAsync(ct);
        return result;
    }

    public async Task<WarehouseSnapshot> RestartAsync(Guid id, long? expectedRevision, CancellationToken ct)
    {
        WarehouseModel.Require(expectedRevision.HasValue, "revision_required", "Supply expectedRevision from the latest response.", 400);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var source = await LoadAsync(id, ct);
        source.CheckRevision(expectedRevision!.Value);
        var saved = Seed(source);
        WarehouseModel.Require(saved is not null || CanCapture(source), "restart_unavailable",
            "This run has no saved starting setup. Create a fresh live scenario to enable restart.");
        var seed = saved is null ? ScenarioSeed.Capture(source) : JsonSerializer.Deserialize<ScenarioSeed>(saved, SeedJson)!;
        const string suffix = " (restart)";
        var originalName = source.Name.EndsWith(suffix, StringComparison.Ordinal)
            ? source.Name[..^suffix.Length] : source.Name;
        var copy = seed.Start(originalName[..Math.Min(originalName.Length, 100 - suffix.Length)] + suffix, algorithms);
        db.Warehouses.Add(copy);
        db.Entry(copy).Property<string>("ScenarioSeed").CurrentValue = JsonSerializer.Serialize(seed, SeedJson);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Snapshot(copy);
    }

    private static bool CanCapture(WarehouseModel warehouse) => warehouse.Tick == 0 && warehouse.Robots.Count > 0;

    private string? Seed(WarehouseModel warehouse) => db.Entry(warehouse).Property<string>("ScenarioSeed").CurrentValue;

    private void CaptureSeed(WarehouseModel warehouse)
        => db.Entry(warehouse).Property<string>("ScenarioSeed").CurrentValue =
            JsonSerializer.Serialize(ScenarioSeed.Capture(warehouse), SeedJson);

    private WarehouseSnapshot Snapshot(WarehouseModel warehouse)
        => WarehouseSnapshot.From(warehouse, CanCapture(warehouse) || Seed(warehouse) is not null);

    private async Task<WarehouseModel> LoadAsync(Guid id, CancellationToken ct)
        => await AggregateQuery.SingleOrDefaultAsync(w => w.Id == id, ct)
           ?? throw new RuleViolation("warehouse_not_found", "Warehouse was not found.", 404);
}
