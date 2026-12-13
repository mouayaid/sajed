using System.Text.RegularExpressions;

namespace Sajed.Api.Services;

public sealed record CheckoutRequest(string? Email, CheckoutAddress? Delivery, CheckoutAddress? Billing);
public sealed record CheckoutAddress(string? FirstName, string? LastName, string? Street, string? HouseNumber,
    string? AddressLine2, string? PostalCode, string? City, string? Country);

internal static partial class CheckoutValidation
{
    public static Dictionary<string, string> Validate(CheckoutRequest request)
    {
        var errors = new Dictionary<string, string>();
        var email = request.Email?.Trim();
        if (string.IsNullOrEmpty(email) || email.Length > 254 || !EmailPattern().IsMatch(email))
            errors["email"] = "Bitte geben Sie eine gültige E-Mail-Adresse ein (höchstens 254 Zeichen).";

        ValidateAddress("delivery", request.Delivery, errors);
        if (request.Billing is not null) ValidateAddress("billing", request.Billing, errors);
        return errors;
    }

    private static void ValidateAddress(string prefix, CheckoutAddress? address, Dictionary<string, string> errors)
    {
        CheckText("firstName", address?.FirstName, 80);
        CheckText("lastName", address?.LastName, 80);
        CheckText("street", address?.Street, 120);
        CheckText("houseNumber", address?.HouseNumber, 20);
        CheckText("addressLine2", address?.AddressLine2, 120, optional: true);
        CheckText("city", address?.City, 100);

        if (!PostalCodePattern().IsMatch(address?.PostalCode?.Trim() ?? ""))
            errors[$"{prefix}.postalCode"] = "Bitte geben Sie eine fünfstellige deutsche Postleitzahl ein.";
        if (address?.Country?.Trim() != "DE")
            errors[$"{prefix}.country"] = "Als Land ist derzeit nur Deutschland verfügbar.";

        void CheckText(string field, string? value, int max, bool optional = false)
        {
            var text = value?.Trim() ?? "";
            if (!optional && text.Length == 0) errors[$"{prefix}.{field}"] = "Bitte füllen Sie dieses Feld aus.";
            else if (text.Length > max || text.Any(char.IsControl))
                errors[$"{prefix}.{field}"] = $"Bitte geben Sie höchstens {max} Zeichen ohne Steuerzeichen ein.";
        }
    }

    [GeneratedRegex(@"\A[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]+\z")]
    private static partial Regex EmailPattern();

    [GeneratedRegex(@"\A[0-9]{5}\z")]
    private static partial Regex PostalCodePattern();
}
