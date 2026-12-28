package br.com.drizziecity.canapi;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Abre o jogo, que fica inteiro em assets/, numa WebView em tela cheia. A internet só serve ao tempo em Canapi e, com a chave do jogador, ao trânsito medido. */
public class Principal extends Activity {
    private static final String HOST = "canapi.app.invalid", CLIMA = "api.open-meteo.com", RUAS = "api.tomtom.com", INICIO = "https://" + HOST + "/index.html";
    private static final int ARQUIVO = 7;
    private WebView web;
    private FrameLayout caixa;
    private ValueCallback<Uri[]> espera;
    private long ultimoVoltar;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        telaRapida();
        caixa = new FrameLayout(this);
        caixa.setBackgroundColor(Color.BLACK);
        caixa.setOnApplyWindowInsetsListener((v, i) -> { // o recorte da câmera não cobre o minimapa
            DisplayCutout c = Build.VERSION.SDK_INT >= 28 ? i.getDisplayCutout() : null;
            if (c == null) v.setPadding(0, 0, 0, 0);
            else v.setPadding(c.getSafeInsetLeft(), 0, c.getSafeInsetRight(), 0);
            return i;
        });
        setContentView(caixa);
        abrir();
        telaCheia();
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::voltar);
    }

    /** Em telas de 90, 120 Hz ou mais, pede o modo mais rápido com a mesma resolução. */
    @SuppressWarnings("deprecation")
    private void telaRapida() {
        Display d = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
        if (d == null) return;
        Display.Mode atual = d.getMode(), melhor = atual;
        for (Display.Mode m : d.getSupportedModes()) {
            boolean igual = m.getPhysicalWidth() == atual.getPhysicalWidth() && m.getPhysicalHeight() == atual.getPhysicalHeight();
            if (igual && m.getRefreshRate() > melhor.getRefreshRate() + .5f && m.getRefreshRate() < 146) melhor = m;
        }
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredDisplayModeId = melhor.getModeId();
        p.preferredRefreshRate = melhor.getRefreshRate();
        getWindow().setAttributes(p);
    }

    private void abrir() {
        web = new WebView(this);
        web.setBackgroundColor(0xff1d1611);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " CanapiApp/1.0");
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> r, FileChooserParams p) {
                if (espera != null) espera.onReceiveValue(null);
                espera = r;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolha o modelo .glb"), ARQUIVO);
                } catch (ActivityNotFoundException e) {
                    espera = null;
                    return false;
                }
                return true;
            }
        });
        caixa.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(INICIO);
    }

    @Override
    protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d);
        if (q != ARQUIVO || espera == null) return;
        Uri u = r == RESULT_OK && d != null ? d.getData() : null;
        espera.onReceiveValue(u == null ? null : new Uri[]{u});
        espera = null;
    }

    private class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String e = u.getScheme();
            if (!"https".equals(e) && !"http".equals(e)) return null; // blob: e data: são internos
            if ("https".equals(e) && (CLIMA.equals(u.getHost()) || RUAS.equals(u.getHost()))) return null; // tempo e trânsito ao vivo; sem rede, o jogo estima
            String c = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", "");
            if (HOST.equals(u.getHost()) && !c.contains("..")) try {
                InputStream f = getAssets().open("jogo/" + c);
                return resposta(200, "OK", tipo(c), f);
            } catch (IOException x) { /* não existe: 404 */ }
            return resposta(404, "Not Found", "text/plain", new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // faltou memória: reabre em vez de fechar
            if (v != web) return true;
            caixa.removeView(web);
            web.destroy();
            Toast.makeText(Principal.this, "O aparelho ficou sem memória. Reabrindo o jogo…", Toast.LENGTH_LONG).show();
            abrir();
            return true;
        }
    }

    private static WebResourceResponse resposta(int n, String m, String t, InputStream f) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        boolean texto = t.startsWith("text/");
        return new WebResourceResponse(t, texto ? "utf-8" : null, n, m, h, f);
    }

    private static String tipo(String c) {
        if (c.endsWith(".html")) return "text/html";
        if (c.endsWith(".js")) return "text/javascript";
        if (c.endsWith(".css")) return "text/css";
        if (c.endsWith(".woff2")) return "font/woff2";
        if (c.endsWith(".glb")) return "model/gltf-binary";
        return "application/octet-stream";
    }

    private void voltar() {
        web.evaluateJavascript("typeof voltarApp==='function'?voltarApp():0", r -> {
            if ("1".equals(r)) return;
            long t = System.currentTimeMillis();
            if (t - ultimoVoltar < 2500) finish();
            else Toast.makeText(this, "Toque em Voltar de novo para sair", Toast.LENGTH_SHORT).show();
            ultimoVoltar = t;
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { voltar(); }

    @SuppressWarnings("deprecation")
    private void telaCheia() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) telaCheia(); }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); telaCheia(); }

    @Override
    protected void onDestroy() { caixa.removeAllViews(); web.destroy(); super.onDestroy(); }
}
