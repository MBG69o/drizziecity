#pragma once

#include <cstdint>
#include <string>
#include <vector>

// Funcoes puras, sem dependencia do servidor.

/// Divide a mensagem em linhas de ate `limit` bytes, sem cortar palavras nem codigos {RRGGBB},
/// e repete a ultima cor no inicio de cada linha.
std::vector<std::string> splitMessage(const std::string& text, size_t limit);

/// 1234567 -> "1.234.567" (com prefixo e sinal: "-R$ 1.234").
std::string formatMoney(int32_t amount, const std::string& prefix, char separator);

/// 3725 -> "01:02:05"
std::string formatDuration(int32_t seconds);

/// Aceita "Nome_Sobrenome" (duas ou tres partes, cada uma com inicial maiuscula).
bool isRoleplayName(const std::string& name);

/// Texto hexadecimal gerado pela fonte de aleatoriedade do sistema operacional.
std::string randomToken(size_t length);
