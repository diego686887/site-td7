# Teste de navegador. Rode: node tests/e2e-server.js & python3 tests/e2e.py
import sys, urllib.parse
from playwright.sync_api import sync_playwright
B = 'http://127.0.0.1:4599'
errors, results = [], []
def check(name, ok):
    results.append(ok); print(('ok  ' if ok else 'FALHOU ') + name)

def login(page, uid):
    r = page.context.request.get(B + '/auth/login', max_redirects=0)
    state = urllib.parse.parse_qs(urllib.parse.urlparse(r.headers['location']).query)['state'][0]
    page.goto(f'{B}/auth/callback?code=code-{uid}&state={state}')
    page.wait_for_selector('.ident')

with sync_playwright() as p:
    br = p.chromium.launch()
    for label, w, h in [('desktop', 1366, 850), ('tablet', 820, 1100), ('celular', 375, 760)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}); page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '401' not in m.text else None)
        page.goto(B); page.wait_for_selector('.gate'); page.wait_for_timeout(1200)
        page.screenshot(path=f'/tmp/{label}-entrada.png')
        page.get_by_role('button', name='Rejeitar não essenciais').click()
        login(page, '100001')
        for path in ['/painel', '/hierarquia', '/estudo-elite', '/financeiro', '/rebaixamentos', '/geral?aba=membros', '/geral?aba=rebaixar', '/geral?aba=financeiro', '/geral?aba=historicos', '/geral?aba=config', '/privacidade', '/termos', '/cookies']:
            page.goto(B + path); page.wait_for_selector('main h1'); page.wait_for_load_state('networkidle')
            over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
            unnamed = page.evaluate('''[...document.querySelectorAll('input,select,textarea,button,a')].filter(e => e.offsetParent && !(e.labels?.length || e.getAttribute('aria-label') || e.placeholder || e.textContent.trim())).length''')
            one_h1 = page.locator('h1').count() == 1
            check(f'{label} {path}: sem rolagem lateral={over<=0}, sem controle anônimo={unnamed==0}, um h1={one_h1}', over <= 0 and unnamed == 0 and one_h1)
            page.screenshot(path=f"/tmp/{label}-{path.strip('/').replace('?aba=','-')}.png")
        if label == 'celular':
            page.goto(B + '/painel'); page.wait_for_selector('.ident')
            page.get_by_role('button', name='Menu').click(); page.wait_for_timeout(300)
            check('menu do celular abre', page.locator('.side.open').is_visible())
            page.keyboard.press('Escape'); page.wait_for_timeout(300)
            check('menu fecha com Esc', page.locator('.side.open').count() == 0)
        if label == 'desktop':
            # fluxos completos pela interface
            page.goto(B + '/estudo-elite'); page.get_by_role('button', name='Novo material').click()
            for f, v in [('Assunto', 'Defesa'), ('Título', 'Posicionamento'), ('Conteúdo', '<b>texto</b>')]: page.get_by_label(f, exact=True).fill(v)
            page.get_by_role('button', name='Salvar material').click(); page.wait_for_selector('text=Posicionamento')
            page.get_by_role('button', name='Defesa').click()
            check('material salvo e HTML exibido como texto', page.locator('article b').count() == 0 and page.locator('text=<b>texto</b>').is_visible())
            page.goto(B + '/geral?aba=financeiro')
            page.get_by_label('Bounty', exact=True).fill('1500000'); page.get_by_label('Dinheiro', exact=True).fill('320000'); page.get_by_label('Justificativa').fill('Registro inicial do caixa')
            page.get_by_role('button', name='Revisar alteração').click(); page.get_by_role('button', name='Salvar valores').click()
            page.wait_for_selector('td >> text=Registro inicial do caixa'); check('edição financeira pela página Geral', True)
            page.screenshot(path='/tmp/desktop-financeiro-preenchido.png', full_page=True)
            page.goto(B + '/geral?aba=rebaixar'); page.locator('form select').nth(0).select_option('100012')
            page.wait_for_selector('text=Cargo atual: Recrutador'); page.locator('form select').nth(1).select_option('vapor')
            page.get_by_label('Justificativa (mínimo de 10 caracteres)').fill('Sem atividade no recrutamento')
            page.get_by_role('button', name='Revisar rebaixamento').click(); page.screenshot(path='/tmp/desktop-confirmacao.png')
            page.get_by_role('button', name='Rebaixar', exact=True).click()
            check('sem marcar a confirmação nada acontece', page.locator('dialog').count() == 1)
            page.get_by_label('Conferi os dados').check(); page.get_by_role('button', name='Rebaixar', exact=True).click()
            page.wait_for_selector('.toast >> text=agora é Vapor'); check('rebaixamento pela interface', True)
            page.goto(B + '/rebaixamentos'); page.wait_for_selector('.log'); check('log de rebaixamento aparece no site', page.locator('.log.concluido >> text=Sem atividade no recrutamento').count() == 1)
            page.goto(B + '/hierarquia'); page.wait_for_selector('.rung'); check('cargos começam fechados', page.locator('.people:visible').count() == 0); page.get_by_role('button', name='Dono').focus(); page.keyboard.press('Enter')
            check('cargo expande pelo teclado', page.locator('#p-dono').is_visible())
            page.get_by_role('searchbox').fill('atirador')
            check('pesquisa de membro', page.locator('.people li:visible').count() == 1)
            page.get_by_role('searchbox').fill(''); page.screenshot(path='/tmp/desktop-hierarquia-aberta.png')
            page.get_by_role('button', name='Sair').click(); page.wait_for_selector('.gate'); check('logout', True)
        ctx.close()
    ctx = br.new_context(); page = ctx.new_page(); login(page, '100021')
    check('Cria não vê Estudo Elite, Financeiro nem Geral no menu', page.locator('.side a.nav').all_inner_texts() == ['Dashboard', 'Hierarquia'])
    page.goto(B + '/estudo-elite'); page.wait_for_selector('text=Acesso restrito'); check('URL direta bloqueada', True)
    br.close()
errors = [e for e in errors if 'status of 401' not in e]
print('erros no console:', errors)
print(f'{sum(results)}/{len(results)} verificações')
sys.exit(0 if all(results) and not errors else 1)
