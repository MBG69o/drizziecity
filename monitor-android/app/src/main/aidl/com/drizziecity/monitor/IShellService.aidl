package com.drizziecity.monitor;

interface IShellService {
    // Código reservado pelo Shizuku para encerrar o serviço.
    void destroy() = 16777114;
    String exec(String command) = 1;
}
