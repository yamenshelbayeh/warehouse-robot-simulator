using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using Warehouse.Api.Persistence;
using WarehouseModel = Warehouse.Api.Domain.Warehouse;

namespace Warehouse.Api.Tests;

public sealed class MigrationUpgradeTests
{
    [PostgresFact]
    public async Task UpgradePreservesExistingRobotAndReadinessRejectsOldSchema()
    {
        var settings = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("WAREHOUSE_TEST_POSTGRES"))
        {
            Database = $"warehouse_tests_{Guid.NewGuid():N}"
        };
        await using var db = new WarehouseDbContext(new DbContextOptionsBuilder<WarehouseDbContext>()
            .UseNpgsql(settings.ConnectionString).Options);
        try
        {
            await db.GetService<IMigrator>().MigrateAsync("20261020140044_InitialWarehouse");
            var warehouse = WarehouseModel.Create("Existing warehouse", 1, 2);
            db.Warehouses.Add(warehouse);
            await db.SaveChangesAsync();
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO "WarehouseRobot" ("WarehouseId", "Id", "Row", "Column", "State", "Battery", "Capacity", "Enabled", "CarryingItem")
                VALUES ({warehouse.Id}, 1, 0, 0, 'Idle', 87, 5, TRUE, FALSE)
                """);
            await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.ConfigureServices(services =>
                {
                    services.RemoveAll<DbContextOptions<WarehouseDbContext>>();
                    services.RemoveAll<IDbContextOptionsConfiguration<WarehouseDbContext>>();
                    services.AddDbContext<WarehouseDbContext>(options => options.UseNpgsql(settings.ConnectionString));
                });
            });
            using var client = factory.CreateClient();
            var ready = await client.GetAsync("/health/ready");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, ready.StatusCode);
            Assert.Contains("migrations_pending", await ready.Content.ReadAsStringAsync());

            await db.Database.MigrateAsync();
            db.ChangeTracker.Clear();
            var stored = await db.Warehouses.Include(w => w.Robots).SingleAsync();
            Assert.Equal(warehouse.Id, stored.Id);
            var robot = Assert.Single(stored.Robots);
            Assert.Equal(87, robot.Battery);
            Assert.Equal(0, robot.WaitTicks);
            Assert.False(db.Database.HasPendingModelChanges());
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/ready")).StatusCode);
        }
        finally
        {
            // The name is generated here and never accepts a user-supplied database name.
            await db.Database.EnsureDeletedAsync();
        }
    }
}
