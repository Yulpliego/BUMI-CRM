using Microsoft.AspNetCore.Identity;
using NexoCrm;
using Xunit;

namespace NexoCrm.Tests;

// El hash de contraseña y la contraseña temporal de alta protegen el acceso.
// Un hash que no verifica, o una temporal débil, deja cuentas inseguras.
public class PasswordTests
{
    [Fact]
    public void A_hashed_password_verifies_against_itself_and_rejects_the_wrong_one()
    {
        var hasher = new PasswordHasher<Account>();
        var account = new Account();
        var hash = hasher.HashPassword(account, "Bumi-Super-2026!");

        Assert.Equal(PasswordVerificationResult.Success,
            hasher.VerifyHashedPassword(account, hash, "Bumi-Super-2026!"));
        Assert.Equal(PasswordVerificationResult.Failed,
            hasher.VerifyHashedPassword(account, hash, "otra-contraseña"));
    }

    [Fact]
    public void Temporary_password_meets_the_policy_and_is_unique_each_time()
    {
        var first = AuthEndpoints.TemporaryPassword();
        var second = AuthEndpoints.TemporaryPassword();

        Assert.True(AuthEndpoints.ValidNewPassword(first));
        Assert.StartsWith("Bumi-", first);
        Assert.NotEqual(first, second);
    }

    [Theory]
    [InlineData("corta", false)]          // menos de 12
    [InlineData("doce-carac!!", true)]    // exactamente 12
    [InlineData(null, false)]
    public void ValidNewPassword_requires_twelve_to_one_hundred_twenty_eight_characters(string? password, bool expected)
        => Assert.Equal(expected, AuthEndpoints.ValidNewPassword(password));
}
