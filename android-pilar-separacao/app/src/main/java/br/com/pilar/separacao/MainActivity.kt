package br.com.pilar.separacao

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

/**
 * Abre somente a tela de separação do sistema (separar pedidos, vagas de separação e localizar produto),
 * sem o menu da web. A entrada com e-mail e senha é a mesma do sistema e fica guardada no aparelho.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private lateinit var aviso: LinearLayout
    private lateinit var status: TextView
    private lateinit var btnTentar: Button

    private val base = BuildConfig.APP_BASE_URL
    private val inicio = "$base/separacao"
    private var falhou = false
    private val relogio = Handler(Looper.getMainLooper())
    private val tempoLimite = Runnable {
        if (!falhou && aviso.visibility == View.VISIBLE) mostrarErro("A tela demorou para abrir. Toque abaixo para tentar de novo.")
    }

    /** Caminhos que o aplicativo pode mostrar; qualquer outro volta para a separação. */
    private fun permitido(url: String?): Boolean {
        val caminho = runCatching { Uri.parse(url.orEmpty()).path.orEmpty() }.getOrDefault("")
        return caminho.startsWith("/separacao") || caminho.startsWith("/login") || caminho.startsWith("/auth") || caminho.startsWith("/reset")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        web = findViewById(R.id.webPainel)
        web.setBackgroundColor(getColor(R.color.bg_page))
        aviso = findViewById(R.id.painelAviso)
        status = findViewById(R.id.txtStatus)
        btnTentar = findViewById(R.id.btnTentarNovamente)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString PilarSeparacao"
        }
        CookieManager.getInstance().setAcceptCookie(true)

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val url = req.url.toString()
                if (url.startsWith(base)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                return true
            }

            // A web troca de tela sem recarregar a página; por isso a conferência do caminho fica aqui.
            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                super.doUpdateVisitedHistory(view, url, isReload)
                if (url != null && url.startsWith(base) && !permitido(url)) view.post { view.loadUrl(inicio) }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!falhou && permitido(url)) mostrarTela()
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) mostrarErro("Não foi possível abrir a separação. Verifique a internet do aparelho.")
            }
        }

        btnTentar.setOnClickListener { recarregar() }
        findViewById<View>(R.id.areaOculta).setOnLongClickListener {
            abrirOpcoes()
            true
        }
        recarregar()
    }

    /** Opções escondidas do aplicativo: segurar o canto superior direito da tela. */
    private fun abrirOpcoes() {
        val versao = AtualizadorApp.versaoInstalada(this)
        val opcoes = arrayOf(
            "Recarregar a tela",
            if (versao.isEmpty()) "Atualizar aplicativo" else "Atualizar aplicativo · v$versao",
        )
        AlertDialog.Builder(this)
            .setTitle("Opções")
            .setItems(opcoes) { _, indice ->
                if (indice == 0) recarregar()
                else AtualizadorApp.atualizar(this) { msg -> Toast.makeText(this, msg, Toast.LENGTH_SHORT).show() }
            }
            .setNegativeButton("Fechar", null)
            .show()
    }

    override fun onDestroy() {
        relogio.removeCallbacks(tempoLimite)
        if (::web.isInitialized) {
            web.stopLoading()
            web.destroy()
        }
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) web.onResume()
    }

    override fun onPause() {
        if (::web.isInitialized) web.onPause()
        super.onPause()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    private fun recarregar() {
        falhou = false
        relogio.removeCallbacks(tempoLimite)
        relogio.postDelayed(tempoLimite, 25_000L)
        web.visibility = View.INVISIBLE
        aviso.visibility = View.VISIBLE
        btnTentar.visibility = View.GONE
        status.text = "Abrindo a separação…"
        web.loadUrl(inicio)
    }

    private fun mostrarTela() {
        relogio.removeCallbacks(tempoLimite)
        web.visibility = View.VISIBLE
        aviso.visibility = View.GONE
    }

    private fun mostrarErro(mensagem: String) {
        falhou = true
        relogio.removeCallbacks(tempoLimite)
        web.visibility = View.INVISIBLE
        aviso.visibility = View.VISIBLE
        btnTentar.visibility = View.VISIBLE
        status.text = mensagem
    }
}
