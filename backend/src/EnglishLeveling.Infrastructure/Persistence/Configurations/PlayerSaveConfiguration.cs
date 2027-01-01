using EnglishLeveling.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace EnglishLeveling.Infrastructure.Persistence.Configurations;

public sealed class PlayerSaveConfiguration : IEntityTypeConfiguration<PlayerSave>
{
    public void Configure(EntityTypeBuilder<PlayerSave> builder)
    {
        builder.HasKey(s => s.UserId);
        builder.HasOne<User>().WithOne().HasForeignKey<PlayerSave>(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        // « json » garde le texte tel quel ; « jsonb » changerait l'ordre des clés.
        builder.Property(s => s.Data).HasColumnType("json");
    }
}
