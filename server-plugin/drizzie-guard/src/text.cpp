#include "text.hpp"

#include <cstdio>
#include <random>

static bool isHex(char c)
{
	return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

static bool isColour(const std::string& s, size_t at)
{
	if (at + 8 > s.size() || s[at] != '{' || s[at + 7] != '}')
	{
		return false;
	}
	for (size_t i = at + 1; i < at + 7; ++i)
	{
		if (!isHex(s[i]))
		{
			return false;
		}
	}
	return true;
}

std::vector<std::string> splitMessage(const std::string& text, size_t limit)
{
	std::vector<std::string> lines;
	std::string colour;
	size_t pos = 0;
	while (pos < text.size())
	{
		const size_t room = limit - colour.size();
		size_t end = text.size();
		if (end - pos > room)
		{
			end = pos + room;
			const size_t space = text.rfind(' ', end);
			if (space != std::string::npos && space > pos)
			{
				end = space;
			}
			else
			{
				// Palavra maior que a linha: corta, mas nunca dentro de {RRGGBB}.
				for (size_t i = end > pos + 7 ? end - 7 : pos + 1; i < end; ++i)
				{
					if (isColour(text, i))
					{
						end = i;
						break;
					}
				}
			}
		}
		lines.push_back(colour + text.substr(pos, end - pos));
		for (size_t i = pos; i < end; ++i)
		{
			if (isColour(text, i))
			{
				colour = text.substr(i, 8);
			}
		}
		pos = end;
		while (pos < text.size() && text[pos] == ' ')
		{
			++pos;
		}
	}
	return lines;
}

std::string formatMoney(int32_t amount, const std::string& prefix, char separator)
{
	const int64_t wide = amount;
	const std::string digits = std::to_string(wide < 0 ? -wide : wide);
	std::string out = (wide < 0 ? "-" : "") + prefix;
	for (size_t i = 0; i < digits.size(); ++i)
	{
		if (i && (digits.size() - i) % 3 == 0)
		{
			out += separator;
		}
		out += digits[i];
	}
	return out;
}

std::string formatDuration(int32_t seconds)
{
	if (seconds < 0)
	{
		seconds = 0;
	}
	char buffer[32];
	snprintf(buffer, sizeof(buffer), "%02d:%02d:%02d", int(seconds / 3600), int(seconds / 60 % 60), int(seconds % 60));
	return buffer;
}

bool isRoleplayName(const std::string& name)
{
	int parts = 1;
	size_t length = 0;
	for (char c : name)
	{
		if (c == '_')
		{
			if (length < 2)
			{
				return false;
			}
			++parts;
			length = 0;
			continue;
		}
		const bool upper = c >= 'A' && c <= 'Z';
		const bool lower = c >= 'a' && c <= 'z';
		if (length == 0 ? !upper : !(upper || lower))
		{
			return false;
		}
		++length;
	}
	return length >= 2 && (parts == 2 || parts == 3);
}

std::string randomToken(size_t length)
{
	static const char HEX[] = "0123456789abcdef";
	std::random_device source;
	std::string out;
	out.reserve(length);
	while (out.size() < length)
	{
		unsigned value = source();
		for (int i = 0; i < 8 && out.size() < length; ++i, value >>= 4)
		{
			out += HEX[value & 15];
		}
	}
	return out;
}
