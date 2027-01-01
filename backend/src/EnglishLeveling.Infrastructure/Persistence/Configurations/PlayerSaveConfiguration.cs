using EnglishLeveling.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace EnglishLeveling.Infrastructure.Persistence.Configurations;

public sealed class PlayerSaveConfiguration : IEntityTypeConfiguration<PlayerSave>
{
    public void Configure(EntityTypeBuilder<PlayerSave> builder)
    {
        builder.HasKey(s => new { s.UserId, s.Language });
        builder.HasOne<User>().WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Property(s => s.Language).HasMaxLength(2);
        // « json » garde le texte tel quel ; « jsonb » changerait l'ordre des clés.
        builder.Property(s => s.Data).HasColumnType("json");
    }
}
