using System.Security.Claims;
using NexoCrm;
using Xunit;

namespace NexoCrm.Tests;

// Las reglas de acceso deciden quién ve qué: un gerente ve toda la cartera,
// el resto solo lo suyo. Un error aquí es una fuga de datos entre vendedores.
public class CrmRulesTests
{
    private static ClaimsPrincipal User(int id, string role) => new(new ClaimsIdentity(
        [new Claim(ClaimTypes.NameIdentifier, id.ToString()), new Claim(ClaimTypes.Role, role)], "test"));

    [Theory]
    [InlineData("Administrador", true)]
    [InlineData("Gerente", true)]
    [InlineData("Vendedor", false)]
    [InlineData("Marketing", false)]
    public void IsManager_only_for_administration_roles(string role, bool expected)
        => Assert.Equal(expected, User(7, role).IsManager());

    [Fact]
    public void A_manager_can_see_any_owner()
    {
        var manager = User(1, "Gerente");
        Assert.True(manager.CanSee(1));
        Assert.True(manager.CanSee(999));
    }

    [Fact]
    public void A_seller_can_see_only_their_own_records()
    {
        var seller = User(5, "Vendedor");
        Assert.True(seller.CanSee(5));
        Assert.False(seller.CanSee(6));
    }

    [Theory]
    [InlineData("ventas@nexo.test", true)]
    [InlineData("", true)]                 // vacío se permite (correo opcional)
    [InlineData("sin-arroba", false)]
    [InlineData("falta@dominio", false)]
    public void Email_validates_format_and_allows_empty(string value, bool valid)
        => Assert.Equal(valid, CrmRules.Email(value));

    [Fact]
    public void Text_enforces_length_and_required()
    {
        Assert.True(CrmRules.Text("hola", 10));
        Assert.False(CrmRules.Text("demasiado largo", 4));
        Assert.False(CrmRules.Text("  ", 10, required: true)); // solo espacios
        Assert.True(CrmRules.Text(" dato ", 10, required: true));
    }

    [Theory]
    [InlineData("1.255", "1.26")]
    [InlineData("2.344", "2.34")]
    [InlineData("-1.255", "-1.26")] // medio hacia afuera también en negativos
    public void Round_uses_two_decimals_away_from_zero(string input, string expected)
    {
        var culture = System.Globalization.CultureInfo.InvariantCulture;
        Assert.Equal(decimal.Parse(expected, culture), CrmRules.Round(decimal.Parse(input, culture)));
    }
}
