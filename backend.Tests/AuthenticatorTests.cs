using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using NexoCrm;
using Xunit;

namespace NexoCrm.Tests;

// La verificación TOTP protege cada inicio de sesión: un código válido debe pasar,
// y el mismo código no debe servir dos veces (replay).
public class AuthenticatorTests
{
    private static Authenticator NewAuthenticator() => new(new EphemeralDataProtectionProvider());

    // TOTP RFC 6238 (HMACSHA1, periodo 30 s, 6 dígitos) calculado desde el secreto en claro.
    private static string Totp(byte[] key, long step)
    {
        Span<byte> counter = stackalloc byte[8];
        BinaryPrimitives.WriteInt64BigEndian(counter, step);
        var hash = HMACSHA1.HashData(key, counter);
        var position = hash[^1] & 0xf;
        var otp = (BinaryPrimitives.ReadInt32BigEndian(hash.AsSpan(position, 4)) & int.MaxValue) % 1_000_000;
        return otp.ToString("D6");
    }

    [Fact]
    public void Verify_accepts_the_current_code_and_returns_its_step()
    {
        var auth = NewAuthenticator();
        var raw = RandomNumberGenerator.GetBytes(20);
        var secret = auth.Protect(raw);
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;

        var used = auth.Verify(secret, Totp(raw, step), -1);

        Assert.Equal(step, used);
    }

    [Fact]
    public void Verify_rejects_a_replayed_code_once_its_step_was_used()
    {
        var auth = NewAuthenticator();
        var raw = RandomNumberGenerator.GetBytes(20);
        var secret = auth.Protect(raw);
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        var code = Totp(raw, step);

        var first = auth.Verify(secret, code, -1);
        var replay = auth.Verify(secret, code, first!.Value);

        Assert.NotNull(first);
        Assert.Null(replay);
    }

    [Theory]
    [InlineData("12345")]   // menos de 6 dígitos
    [InlineData("1234567")] // más de 6 dígitos
    [InlineData("abcdef")]  // no numérico
    [InlineData("")]
    [InlineData(null)]
    public void Verify_rejects_malformed_codes(string? code)
    {
        var auth = NewAuthenticator();
        var secret = auth.Protect(RandomNumberGenerator.GetBytes(20));

        Assert.Null(auth.Verify(secret, code, -1));
    }

    [Fact]
    public void Verify_rejects_a_wrong_six_digit_code()
    {
        var auth = NewAuthenticator();
        var raw = RandomNumberGenerator.GetBytes(20);
        var secret = auth.Protect(raw);
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        var correct = Totp(raw, step);
        var wrong = correct == "000000" ? "111111" : "000000";

        Assert.Null(auth.Verify(secret, wrong, -1));
    }

    [Fact]
    public void RecoveryDigest_normalizes_hyphens_and_case_but_rejects_bad_length()
    {
        var withHyphens = Authenticator.RecoveryDigest("abcdef-123456-ABCDEF-654321");
        var without = Authenticator.RecoveryDigest("abcdef123456abcdef654321");

        Assert.NotNull(withHyphens);
        Assert.Equal(without, withHyphens);
        Assert.Null(Authenticator.RecoveryDigest("short"));
        Assert.Null(Authenticator.RecoveryDigest(null));
    }
}
