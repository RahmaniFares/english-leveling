using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishLeveling.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class Languages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_player_saves",
                schema: "app",
                table: "player_saves");

            migrationBuilder.DropPrimaryKey(
                name: "pk_player_copies",
                schema: "app",
                table: "player_copies");

            migrationBuilder.AddColumn<string>(
                name: "language",
                schema: "app",
                table: "player_saves",
                type: "character varying(2)",
                maxLength: 2,
                nullable: false,
                defaultValue: "en");

            migrationBuilder.AddColumn<string>(
                name: "language",
                schema: "app",
                table: "player_copies",
                type: "character varying(2)",
                maxLength: 2,
                nullable: false,
                defaultValue: "en");

            migrationBuilder.AddPrimaryKey(
                name: "pk_player_saves",
                schema: "app",
                table: "player_saves",
                columns: new[] { "user_id", "language" });

            migrationBuilder.AddPrimaryKey(
                name: "pk_player_copies",
                schema: "app",
                table: "player_copies",
                columns: new[] { "user_id", "language", "label" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "pk_player_saves",
                schema: "app",
                table: "player_saves");

            migrationBuilder.DropPrimaryKey(
                name: "pk_player_copies",
                schema: "app",
                table: "player_copies");

            migrationBuilder.DropColumn(
                name: "language",
                schema: "app",
                table: "player_saves");

            migrationBuilder.DropColumn(
                name: "language",
                schema: "app",
                table: "player_copies");

            migrationBuilder.AddPrimaryKey(
                name: "pk_player_saves",
                schema: "app",
                table: "player_saves",
                column: "user_id");

            migrationBuilder.AddPrimaryKey(
                name: "pk_player_copies",
                schema: "app",
                table: "player_copies",
                columns: new[] { "user_id", "label" });
        }
    }
}
