FROM node:22-slim AS front
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS back
WORKDIR /app
COPY backend/src/EnglishLeveling.Domain/*.csproj src/EnglishLeveling.Domain/
COPY backend/src/EnglishLeveling.Application/*.csproj src/EnglishLeveling.Application/
COPY backend/src/EnglishLeveling.Infrastructure/*.csproj src/EnglishLeveling.Infrastructure/
COPY backend/src/EnglishLeveling.Api/*.csproj src/EnglishLeveling.Api/
RUN dotnet restore src/EnglishLeveling.Api
COPY backend/src/ src/
RUN dotnet publish src/EnglishLeveling.Api -c Release -o /out --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=back /out ./
COPY backend/data/ data/
COPY --from=front /app/dist/english-leveling/browser www/
ENV Data__Path=data Frontend__Path=www Database__Required=true
CMD ["sh", "-c", "exec dotnet EnglishLeveling.Api.dll --Urls http://+:${PORT:-8080}"]
