// FAP 2.0 — container WebKitGTK 4.1 + GTK3.
// Janela única que mostra http://127.0.0.1:<porta>. Nega todas as permissões, não faz downloads
// (o FAP salva arquivos pelo servidor), e abre links externos no navegador padrão via xdg-open.
//
// Compilar: gcc -O2 -Wall -o fap-container src/fap-container.c $(pkg-config --cflags --libs gtk+-3.0 webkit2gtk-4.1)
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <string.h>

#ifndef FAP_VERSION
#define FAP_VERSION "2.0.1"
#endif

static char *origem = NULL;   // "http://127.0.0.1:3000" — só navegamos aqui dentro

static gboolean e_interno(const char *uri) {
    return uri && origem && g_str_has_prefix(uri, origem) &&
           (uri[strlen(origem)] == '\0' || uri[strlen(origem)] == '/' || uri[strlen(origem)] == '?' || uri[strlen(origem)] == '#');
}

static void abrir_fora(const char *uri) {
    // Só http(s): nada de file://, javascript:, etc.
    if (!uri || !(g_str_has_prefix(uri, "https://") || g_str_has_prefix(uri, "http://"))) return;
    gchar *argv[] = { "xdg-open", (gchar *)uri, NULL };
    g_spawn_async(NULL, argv, NULL, G_SPAWN_SEARCH_PATH | G_SPAWN_STDOUT_TO_DEV_NULL | G_SPAWN_STDERR_TO_DEV_NULL, NULL, NULL, NULL, NULL);
}

static gboolean ao_decidir(WebKitWebView *v, WebKitPolicyDecision *d, WebKitPolicyDecisionType tipo, gpointer u) {
    (void)v; (void)u;
    if (tipo != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION && tipo != WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION) return FALSE;
    WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(d));
    const char *uri = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
    if (e_interno(uri) && tipo == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) { webkit_policy_decision_use(d); return TRUE; }
    abrir_fora(uri);
    webkit_policy_decision_ignore(d);
    return TRUE;
}

static GtkWidget *ao_nova_janela(WebKitWebView *v, WebKitNavigationAction *a, gpointer u) {
    (void)v; (void)u;
    abrir_fora(webkit_uri_request_get_uri(webkit_navigation_action_get_request(a)));
    return NULL;
}

static gboolean ao_permissao(WebKitWebView *v, WebKitPermissionRequest *r, gpointer u) {
    (void)v; (void)u;
    webkit_permission_request_deny(r);   // o FAP não precisa de nenhuma permissão
    return TRUE;
}

static void ao_download(WebKitWebContext *c, WebKitDownload *d, gpointer u) {
    (void)c; (void)u;
    webkit_download_cancel(d);           // nada de downloads por blob
}

static gboolean ao_falha(WebKitWebView *v, WebKitLoadEvent e, const gchar *uri, GError *err, gpointer u) {
    (void)e; (void)u; (void)err;
    gchar *html = g_strdup_printf("<meta charset=utf-8><body style='font:16px sans-serif;padding:3em;background:#0D1117;color:#E6EAF0'>"
                                  "<h2>Fedora Advantage Panel</h2><p>Não foi possível abrir %s.</p><p>O servidor do FAP não está respondendo.</p>", uri);
    webkit_web_view_load_alternate_html(v, html, uri, NULL);
    g_free(html);
    return TRUE;
}

int main(int argc, char **argv) {
    // Nome do programa = classe da janela (StartupWMClass=fap do .desktop): o menu e a barra de tarefas
    // ligam a janela ao ícone do FAP em vez do ícone genérico do WebKit.
    g_set_prgname("fap");
    g_set_application_name("Fedora Advantage Panel");
    gtk_init(&argc, &argv);
    const char *url = argc > 1 ? argv[1] : "http://127.0.0.1:3000";
    if (!g_str_has_prefix(url, "http://127.0.0.1:") && !g_str_has_prefix(url, "http://localhost:")) {
        g_printerr("FAP: só endereços locais são permitidos.\n");
        return 2;
    }
    origem = g_strdup(url);
    char *barra = strchr(origem + 7, '/'); if (barra) *barra = '\0';

    // Dados do WebKit isolados e efêmeros: sem cookies/cache persistentes, nada de armazenamento no disco.
    WebKitWebContext *ctx = webkit_web_context_new_ephemeral();
    g_signal_connect(ctx, "download-started", G_CALLBACK(ao_download), NULL);
    GtkWidget *janela = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(janela), "Fedora Advantage Panel");
    gtk_window_set_default_size(GTK_WINDOW(janela), 1280, 900);
    gtk_window_set_icon_name(GTK_WINDOW(janela), "fap");
    gtk_window_set_icon_from_file(GTK_WINDOW(janela), "/usr/lib/fap/web/img/fap-256.png", NULL);   // garante o ícone mesmo sem cache de ícones
    gtk_window_set_default_icon_name("fap");
    GtkWidget *wv = webkit_web_view_new_with_context(ctx);
    WebKitSettings *s = webkit_web_view_get_settings(WEBKIT_WEB_VIEW(wv));
    webkit_settings_set_enable_developer_extras(s, FALSE);
    webkit_settings_set_enable_write_console_messages_to_stdout(s, FALSE);
    webkit_settings_set_enable_javascript_markup(s, TRUE);
    webkit_settings_set_allow_file_access_from_file_urls(s, FALSE);
    webkit_settings_set_allow_universal_access_from_file_urls(s, FALSE);
    g_signal_connect(wv, "decide-policy", G_CALLBACK(ao_decidir), NULL);
    g_signal_connect(wv, "create", G_CALLBACK(ao_nova_janela), NULL);
    g_signal_connect(wv, "permission-request", G_CALLBACK(ao_permissao), NULL);
    g_signal_connect(wv, "load-failed", G_CALLBACK(ao_falha), NULL);
    g_signal_connect(janela, "destroy", G_CALLBACK(gtk_main_quit), NULL);
    gtk_container_add(GTK_CONTAINER(janela), wv);
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(wv), url);
    gtk_widget_show_all(janela);
    gtk_main();
    g_free(origem);
    return 0;
}
