package com.nexusarcade.app.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nexusarcade.app.data.*
import kotlinx.coroutines.launch

@Composable
fun AuthScreen() {
    var register by remember { mutableStateOf(false) }
    var server by remember { mutableStateOf(Session.serverUrl) }
    var login by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Spacer(Modifier.height(40.dp))
        Text("NEXUS", fontSize = 44.sp, fontWeight = FontWeight.Black, color = Purple)
        Text("ARCADE", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Cyan, letterSpacing = 8.sp)
        Text("Grave, transmita e jogue junto", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp, bottom = 32.dp))

        OutlinedTextField(login, { login = it }, label = { Text(if (register) "Usuário" else "Usuário ou e-mail") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        if (register) OutlinedTextField(email, { email = it }, label = { Text("E-mail") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        OutlinedTextField(password, { password = it }, label = { Text("Senha") }, singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        OutlinedTextField(server, { server = it }, label = { Text("Servidor") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))

        ErrorText(error)
        Button(
            enabled = !loading,
            onClick = {
                loading = true; error = null
                Session.serverUrl = server
                Api.init(Session.serverUrl)
                scope.launch {
                    val r = apiCall {
                        if (register) register(RegisterBody(login.trim(), email.trim(), password, null))
                        else login(LoginBody(login.trim(), password))
                    }
                    loading = false
                    r.onSuccess { Session.login(it) }.onFailure { error = it.message }
                }
            },
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp).height(50.dp),
        ) { Text(if (loading) "Aguarde…" else if (register) "Criar conta" else "Entrar") }

        TextButton(onClick = { register = !register; error = null }) {
            Text(if (register) "Já tenho conta — entrar" else "Não tem conta? Cadastre-se")
        }
    }
}
