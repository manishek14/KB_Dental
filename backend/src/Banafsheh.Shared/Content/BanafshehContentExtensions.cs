using System.Text.Json.Nodes;
using OrchardCore.ContentManagement;

namespace Banafsheh.Shared.Content;

/// <summary>
/// Defensive readers for content-item JSON produced by Orchard content fields.
/// Orchard Core 2.1 stores content JSON with System.Text.Json (dynamic
/// JsonDynamicObject over JsonObject). Field JSON shapes:
/// NumericField => { "Value": n }, TextField => { "Text": "..." },
/// UserPickerField => { "UserIds": [...] } — every helper matches keys
/// case-insensitively so either PascalCase or camelCase storage works.
/// </summary>
public static class BanafshehContentExtensions
{
    public static string? GetTextField(this ContentItem item, string part, string field)
    {
        var fieldNode = GetFieldNode(item, part, field);
        if (fieldNode is null)
        {
            return null;
        }

        if (fieldNode is JsonObject obj)
        {
            foreach (var key in new[] { "Text", "text", "value" })
            {
                if (obj.TryGetPropertyValue(key, out var value) &&
                    value is JsonValue jsonValue && jsonValue.TryGetValue<string>(out var text))
                {
                    return text;
                }
            }
        }

        return fieldNode is JsonValue directValue && directValue.TryGetValue<string>(out var direct) ? direct : null;
    }

    public static decimal? GetNumericField(this ContentItem item, string part, string field)
    {
        var fieldNode = GetFieldNode(item, part, field);
        if (fieldNode is null)
        {
            return null;
        }

        if (fieldNode is JsonObject obj)
        {
            foreach (var key in new[] { "Value", "value" })
            {
                if (obj.TryGetPropertyValue(key, out var value) && value is JsonValue jsonValue)
                {
                    if (jsonValue.TryGetValue<decimal>(out var number))
                    {
                        return number;
                    }

                    if (jsonValue.TryGetValue<string>(out var raw) &&
                        decimal.TryParse(raw, System.Globalization.CultureInfo.InvariantCulture, out var parsed))
                    {
                        return parsed;
                    }
                }
            }
        }

        return fieldNode is JsonValue directValue && directValue.TryGetValue<decimal>(out var direct) ? direct : null;
    }

    public static int? GetIntField(this ContentItem item, string part, string field)
    {
        var numeric = item.GetNumericField(part, field);
        return numeric is null ? null : (int)Math.Round(numeric.Value);
    }

    public static string[] GetUserIds(this ContentItem item, string part, string field)
    {
        var fieldNode = GetFieldNode(item, part, field);
        if (fieldNode is not JsonObject obj)
        {
            return [];
        }

        foreach (var key in new[] { "UserIds", "userIds" })
        {
            if (obj.TryGetPropertyValue(key, out var value) && value is JsonArray array)
            {
                return array
                    .Select(node => node?.ToString())
                    .Where(id => !string.IsNullOrWhiteSpace(id))
                    .Select(id => id!)
                    .ToArray();
            }
        }

        return [];
    }

    private static JsonNode? GetFieldNode(ContentItem item, string part, string field)
    {
        JsonObject? data;
        try
        {
            data = (JsonObject?)item.Content;
        }
        catch
        {
            return null;
        }

        if (data is null)
        {
            return null;
        }

        var partNode = GetCaseInsensitive(data, part);
        if (partNode is not JsonObject partObject)
        {
            return partNode;
        }

        return GetCaseInsensitive(partObject, field);
    }

    private static JsonNode? GetCaseInsensitive(JsonObject obj, string name)
    {
        if (obj.TryGetPropertyValue(name, out var node))
        {
            return node;
        }

        foreach (var property in obj)
        {
            if (string.Equals(property.Key, name, StringComparison.OrdinalIgnoreCase))
            {
                return property.Value;
            }
        }

        return null;
    }
}
