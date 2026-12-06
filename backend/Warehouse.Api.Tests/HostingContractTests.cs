using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;

namespace Warehouse.Api.Tests;

public sealed class HostingContractTests
{
    [Fact]
    public async Task DevelopmentOpenApiDescribesWarehouseCommandsAndRequiredRequestFields()
    {
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/openapi/v1.json");
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.IsSuccessStatusCode, $"{response.StatusCode}: {body}");
        using var document = JsonDocument.Parse(body);
        var paths = document.RootElement.GetProperty("paths");
        var cells = paths.GetProperty("/api/warehouses/{id}/cells/{row}/{column}").GetProperty("put");
        var enabled = paths.GetProperty("/api/warehouses/{id}/robots/{robotId}/enabled").GetProperty("put");
        AssertPathParameters(cells, "id", "row", "column");
        AssertPathParameters(enabled, "id", "robotId");
        Assert.True(cells.GetProperty("requestBody").GetProperty("required").GetBoolean());
        Assert.True(enabled.GetProperty("requestBody").GetProperty("required").GetBoolean());
        var schemas = document.RootElement.GetProperty("components").GetProperty("schemas");
        Assert.Equal("boolean", schemas.GetProperty("SetRobotEnabledRequest").GetProperty("properties")
            .GetProperty("enabled").GetProperty("type").GetString());
        Assert.Contains("Shelf", schemas.GetProperty("CellType").GetProperty("enum").EnumerateArray()
            .Select(item => item.GetString()));
        Assert.True(paths.GetProperty("/api/warehouses/{id}/tasks/assign-next").TryGetProperty("post", out _));
    }

    [PostgresFact]
    public async Task ProductionLivenessSurvivesUnavailableDatabaseAndDoesNotPublishOpenApi()
    {
        // Connect only to the disposable test server, using a database name that was never created.
        var settings = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("WAREHOUSE_TEST_POSTGRES"))
        {
            Database = $"warehouse_tests_missing_{Guid.NewGuid():N}",
            Timeout = 3
        };
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Production");
            builder.UseSetting("ConnectionStrings:Warehouse", settings.ConnectionString);
        });
        using var client = factory.CreateClient();
        using var live = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, live.StatusCode);
        using var status = JsonDocument.Parse(await live.Content.ReadAsStringAsync());
        Assert.Equal("running", status.RootElement.GetProperty("status").GetString());
        await WarehouseCommandTests.Problem(await client.GetAsync("/health/ready"),
            HttpStatusCode.ServiceUnavailable, "database_unavailable", includesCode: false);
        using var openApi = await client.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.NotFound, openApi.StatusCode);
    }

    private static void AssertPathParameters(JsonElement operation, params string[] expected)
    {
        var parameters = operation.GetProperty("parameters").EnumerateArray().ToArray();
        Assert.Equal(expected.Order(), parameters.Select(parameter => parameter.GetProperty("name").GetString()).Order());
        Assert.All(parameters, parameter =>
        {
            Assert.Equal("path", parameter.GetProperty("in").GetString());
            Assert.True(parameter.GetProperty("required").GetBoolean());
        });
    }
}
