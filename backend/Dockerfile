# Banafsheh Dental Clinic — Orchard Core backend (orchard service)
# Builds the Banafsheh.Web host (REST API + Orchard Admin, path base /orchard).

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish src/Banafsheh.Web -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:3005 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    DOTNET_NOLOGO=1

# SQLite (banafsheh.db) + tenants + media live here; mount a volume for persistence.
VOLUME /app/App_Data
EXPOSE 3005

ENTRYPOINT ["dotnet", "Banafsheh.Web.dll"]
