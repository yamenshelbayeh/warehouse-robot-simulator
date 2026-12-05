FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY NuGet.Config global.json ./
COPY backend/Simulation/Simulation.csproj backend/Simulation/
COPY backend/Warehouse.Api/Warehouse.Api.csproj backend/Warehouse.Api/
RUN dotnet restore backend/Warehouse.Api/Warehouse.Api.csproj --configfile NuGet.Config
COPY backend/ backend/
RUN dotnet publish backend/Warehouse.Api/Warehouse.Api.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /out ./
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Warehouse.Api.dll"]
