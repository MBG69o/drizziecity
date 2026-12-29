// g++ -std=c++17 -Isrc tests/text_test.cpp src/text.cpp && ./a.out
#include "text.hpp"
#include <cstdio>
#include <cstdlib>

#define CHECK(x) do { if (!(x)) { printf("FALHOU linha %d: %s\n", __LINE__, #x); exit(1); } } while (0)

int main()
{
	CHECK(splitMessage("", 144).empty());
	CHECK(splitMessage("oi", 144) == std::vector<std::string>({ "oi" }));
	CHECK(splitMessage("um dois tres", 7) == std::vector<std::string>({ "um dois", "tres" }));
	CHECK(splitMessage(std::string(300, 'x'), 144).size() == 3);

	const auto coloured = splitMessage("{FF0000}aaaa bbbb cccc dddd", 20);
	for (const auto& line : coloured)
	{
		CHECK(line.size() <= 20 && line.compare(0, 8, "{FF0000}") == 0);
	}

	// Nenhum corte pode cair dentro de um codigo de cor, e nada pode se perder.
	for (int pad = 0; pad != 60; ++pad)
	{
		const std::string text = std::string(pad, 'y') + "{00FF00}" + std::string(50, 'z');
		size_t letters = 0;
		for (const auto& line : splitMessage(text, 30))
		{
			CHECK(line.size() <= 30);
			std::string plain = line;
			for (size_t at; (at = plain.find("{00FF00}")) != std::string::npos;)
			{
				plain.erase(at, 8);
			}
			CHECK(plain.find_first_of("{}") == std::string::npos);
			letters += plain.size();
		}
		CHECK(letters == size_t(pad + 50));
	}
	CHECK(formatMoney(0, "", '.') == "0");
	CHECK(formatMoney(-1000, "R$ ", '.') == "-R$ 1.000");
	CHECK(formatDuration(-5) == "00:00:00");
	puts("texto: OK");
}
