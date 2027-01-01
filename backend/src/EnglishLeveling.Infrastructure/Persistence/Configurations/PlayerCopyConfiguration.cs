using EnglishLeveling.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace EnglishLeveling.Infrastructure.Persistence.Configurations;

public sealed class PlayerCopyConfiguration : IEntityTypeConfiguration<PlayerCopy>
{
    public void Configure(EntityTypeBuilder<PlayerCopy> builder)
    {
        builder.HasKey(c => new { c.UserId, c.Language, c.Label });
        builder.HasOne<User>().WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.Property(c => c.Language).HasMaxLength(2);
        builder.Property(c => c.Label).HasMaxLength(20);
        builder.Property(c => c.Data).HasColumnType("json");
    }
}
