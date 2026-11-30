using NexoCrm;
using Xunit;

namespace NexoCrm.Tests;

// La URL de PostgreSQL de la nube se traduce a cadena de conexión. Debe aceptar
// una URL válida y rechazar cualquier cosa que no sea postgres directo.
public class CloudPostgresTests
{
    [Fact]
    public void Builds_a_connection_string_from_a_valid_postgres_url()
    {
        var result = CloudPostgres.ConnectionString("postgres://user:s3cr3t@db.example.com:6543/nexo_crm");

        Assert.Contains("Host=db.example.com", result);
        Assert.Contains("Port=6543", result);
        Assert.Contains("Database=nexo_crm", result);
        Assert.Contains("Username=user", result);
    }

    [Fact]
    public void Defaults_to_port_5432_when_the_url_omits_it()
    {
        var result = CloudPostgres.ConnectionString("postgresql://user:pass@localhost/nexo_crm");

        Assert.Contains("Port=5432", result);
    }

    [Theory]
    [InlineData("http://user:pass@host/db")]      // esquema equivocado
    [InlineData("postgres://host/db")]            // sin usuario:contraseña
    [InlineData("postgres://user:pass@host")]     // sin base de datos
    [InlineData("no-es-una-url")]
    [InlineData("")]
    public void Rejects_anything_that_is_not_a_direct_postgres_url(string value)
        => Assert.Throws<InvalidOperationException>(() => CloudPostgres.ConnectionString(value));
}
