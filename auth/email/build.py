# Builds lab115's per-language verification-code emails for Logto (PUT /api/email-templates)
# and one preview page per language. Logto picks the template matching the sign-in page's
# language, then the sign-in experience's fallback language (en), then the connector's own.
import html
import json
import pathlib

# Generated files go to out/ (not committed); upload.py sends out/email-templates.json.
OUT = pathlib.Path(__file__).parent / 'out'
OUT.mkdir(exist_ok=True)

# Sokosoko tokens: ink, muted ink, faint ink, paper-soft, line, brand-soft.
INK, MUTED, FAINT, PAPER_SOFT, LINE, BRAND_SOFT = '#2f3542', '#666b7a', '#8a909c', '#faf7f0', '#e6e0d4', '#fdf1cc'
BASE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"
MONO = "'SF Mono',Menlo,Consolas,'Courier New',monospace"
# Shows the sender as "lab115" instead of the bare address.
SEND_FROM = 'lab115 <auth@lab115.com>'

TYPES = ['SignIn', 'Register', 'ForgotPassword', 'Generic', 'OrganizationInvitation',
         'UserPermissionValidation', 'BindNewIdentifier', 'MfaVerification', 'BindMfa']

ZH_HANT = {
    'html_lang': 'zh-Hant',
    'sep': '',
    'fonts': "'PingFang TC','Microsoft JhengHei',",
    'preheader': '驗證碼 {{code}}，10 分鐘內有效。',
    'valid': '驗證碼 10 分鐘內有效。',
    'ignore': '如果不是你本人在操作，忽略這封郵件就好，你的帳號不會有任何變化。',
    'types': {
        'SignIn': ('{{code}} 是你的 lab115 登入驗證碼', '你的登入驗證碼', '在登入頁輸入這 6 位數字。'),
        'Register': ('{{code}} 是你的 lab115 註冊驗證碼', '歡迎來到 lab115', '在註冊頁輸入這 6 位數字，就能建立帳號。'),
        'ForgotPassword': ('{{code}} 是你的 lab115 重設密碼驗證碼', '重設密碼', '在重設密碼頁輸入這 6 位數字。'),
        'Generic': ('{{code}} 是你的 lab115 驗證碼', '你的驗證碼', '在頁面上輸入這 6 位數字。'),
        'OrganizationInvitation': ('{{code}} 是你的 lab115 邀請驗證碼', '你收到了一個邀請', '在頁面上輸入這 6 位數字，接受邀請。'),
        'UserPermissionValidation': ('{{code}} 是你的 lab115 身分確認驗證碼', '確認是你本人', '在頁面上輸入這 6 位數字，確認是你本人在操作。'),
        'BindNewIdentifier': ('{{code}} 是你的 lab115 綁定驗證碼', '綁定這個電子郵件', '在頁面上輸入這 6 位數字，把這個電子郵件綁定到你的帳號。'),
        'MfaVerification': ('{{code}} 是你的 lab115 兩步驟驗證碼', '兩步驟驗證', '在頁面上輸入這 6 位數字，完成登入。'),
        'BindMfa': ('{{code}} 是你的 lab115 兩步驟驗證設定碼', '開啟兩步驟驗證', '在頁面上輸入這 6 位數字，開啟兩步驟驗證。'),
    },
}

# Tags are Logto's sign-in page languages (what it detects from the browser). lab115's sites
# use en, zh, zh-tw, ja, ko (and vi, which Logto's sign-in page doesn't have: those see en).
LANGS = {
    'zh-CN': {
        'html_lang': 'zh-CN',
        'sep': '',
        'fonts': "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',",
        'preheader': '验证码 {{code}}，10 分钟内有效。',
        'valid': '验证码 10 分钟内有效。',
        'ignore': '如果不是你本人在操作，忽略这封邮件就好，你的账号不会有任何变化。',
        'types': {
            'SignIn': ('{{code}} 是你的 lab115 登录验证码', '你的登录验证码', '在登录页填入这 6 位数字。'),
            'Register': ('{{code}} 是你的 lab115 注册验证码', '欢迎来到 lab115', '在注册页填入这 6 位数字，就能建好账号。'),
            'ForgotPassword': ('{{code}} 是你的 lab115 重设密码验证码', '重设密码', '在重设密码页填入这 6 位数字。'),
            'Generic': ('{{code}} 是你的 lab115 验证码', '你的验证码', '在页面上填入这 6 位数字。'),
            'OrganizationInvitation': ('{{code}} 是你的 lab115 邀请验证码', '你收到了一个邀请', '在页面上填入这 6 位数字，接受邀请。'),
            'UserPermissionValidation': ('{{code}} 是你的 lab115 身份确认验证码', '确认是你本人', '在页面上填入这 6 位数字，确认是你本人在操作。'),
            'BindNewIdentifier': ('{{code}} 是你的 lab115 绑定验证码', '绑定这个邮箱', '在页面上填入这 6 位数字，把这个邮箱绑定到你的账号。'),
            'MfaVerification': ('{{code}} 是你的 lab115 两步验证码', '两步验证', '在页面上填入这 6 位数字，完成登录。'),
            'BindMfa': ('{{code}} 是你的 lab115 两步验证设置码', '开启两步验证', '在页面上填入这 6 位数字，开启两步验证。'),
        },
    },
    'zh-TW': ZH_HANT,
    'zh-HK': ZH_HANT,
    'en': {
        'html_lang': 'en',
        'sep': ' ',
        'fonts': '',
        'preheader': 'Code {{code}}, valid for 10 minutes.',
        'valid': 'The code expires in 10 minutes.',
        'ignore': "If this wasn't you, just ignore this email. Nothing will change on your account.",
        'types': {
            'SignIn': ('{{code}} is your lab115 sign-in code', 'Your sign-in code', 'Enter these 6 digits on the sign-in page.'),
            'Register': ('{{code}} is your lab115 sign-up code', 'Welcome to lab115', 'Enter these 6 digits on the sign-up page to create your account.'),
            'ForgotPassword': ('{{code}} is your lab115 password reset code', 'Reset your password', 'Enter these 6 digits on the password reset page.'),
            'Generic': ('{{code}} is your lab115 verification code', 'Your verification code', 'Enter these 6 digits on the page.'),
            'OrganizationInvitation': ('{{code}} is your lab115 invitation code', "You've been invited", 'Enter these 6 digits on the page to accept the invitation.'),
            'UserPermissionValidation': ("{{code}} is your lab115 identity check code", "Confirm it's you", "Enter these 6 digits on the page to confirm it's you."),
            'BindNewIdentifier': ('{{code}} is your lab115 code to add this email', 'Add this email', 'Enter these 6 digits on the page to add this email to your account.'),
            'MfaVerification': ('{{code}} is your lab115 two-step verification code', 'Two-step verification', 'Enter these 6 digits on the page to finish signing in.'),
            'BindMfa': ('{{code}} is your lab115 two-step setup code', 'Turn on two-step verification', 'Enter these 6 digits on the page to turn on two-step verification.'),
        },
    },
    'ja': {
        'html_lang': 'ja',
        'sep': '',
        'fonts': "'Hiragino Sans','Hiragino Kaku Gothic ProN','Yu Gothic','Meiryo',",
        'preheader': '確認コード {{code}}（10 分間有効）',
        'valid': 'コードの有効期限は 10 分です。',
        'ignore': 'お心当たりがない場合は、このメールを無視してください。アカウントには何も変更されません。',
        'types': {
            'SignIn': ('{{code}} は lab115 のログイン確認コードです', 'ログイン確認コード', 'ログイン画面でこの 6 桁の数字を入力してください。'),
            'Register': ('{{code}} は lab115 の登録確認コードです', 'lab115 へようこそ', '登録画面でこの 6 桁の数字を入力すると、アカウントが作成されます。'),
            'ForgotPassword': ('{{code}} は lab115 のパスワード再設定コードです', 'パスワードの再設定', 'パスワード再設定画面でこの 6 桁の数字を入力してください。'),
            'Generic': ('{{code}} は lab115 の確認コードです', '確認コード', '画面でこの 6 桁の数字を入力してください。'),
            'OrganizationInvitation': ('{{code}} は lab115 の招待コードです', '招待が届いています', '画面でこの 6 桁の数字を入力すると、招待を受け入れます。'),
            'UserPermissionValidation': ('{{code}} は lab115 の本人確認コードです', 'ご本人の確認', '画面でこの 6 桁の数字を入力して、ご本人であることを確認してください。'),
            'BindNewIdentifier': ('{{code}} は lab115 のメールアドレス追加コードです', 'このメールアドレスを追加', '画面でこの 6 桁の数字を入力すると、このメールアドレスがアカウントに追加されます。'),
            'MfaVerification': ('{{code}} は lab115 の 2 段階認証コードです', '2 段階認証', '画面でこの 6 桁の数字を入力して、ログインを完了してください。'),
            'BindMfa': ('{{code}} は lab115 の 2 段階認証設定コードです', '2 段階認証をオンにする', '画面でこの 6 桁の数字を入力すると、2 段階認証がオンになります。'),
        },
    },
    'ko': {
        'html_lang': 'ko',
        'sep': ' ',
        'fonts': "'Apple SD Gothic Neo','Malgun Gothic',",
        'preheader': '인증 코드 {{code}} (10분간 유효)',
        'valid': '코드는 10분 동안 유효합니다.',
        'ignore': '본인이 요청하지 않았다면 이 메일은 무시하셔도 됩니다. 계정에는 아무 변화가 없습니다.',
        # "code: 1234" keeps the subject clear of 은/는 particles that depend on the number.
        'types': {
            'SignIn': ('lab115 로그인 인증 코드: {{code}}', '로그인 인증 코드', '로그인 화면에 이 6자리 숫자를 입력하세요.'),
            'Register': ('lab115 가입 인증 코드: {{code}}', 'lab115에 오신 것을 환영합니다', '가입 화면에 이 6자리 숫자를 입력하면 계정이 만들어집니다.'),
            'ForgotPassword': ('lab115 비밀번호 재설정 코드: {{code}}', '비밀번호 재설정', '비밀번호 재설정 화면에 이 6자리 숫자를 입력하세요.'),
            'Generic': ('lab115 인증 코드: {{code}}', '인증 코드', '화면에 이 6자리 숫자를 입력하세요.'),
            'OrganizationInvitation': ('lab115 초대 코드: {{code}}', '초대가 도착했습니다', '화면에 이 6자리 숫자를 입력하면 초대를 수락합니다.'),
            'UserPermissionValidation': ('lab115 본인 확인 코드: {{code}}', '본인 확인', '화면에 이 6자리 숫자를 입력해 본인임을 확인하세요.'),
            'BindNewIdentifier': ('lab115 이메일 추가 코드: {{code}}', '이 이메일 추가', '화면에 이 6자리 숫자를 입력하면 이 이메일이 계정에 추가됩니다.'),
            'MfaVerification': ('lab115 2단계 인증 코드: {{code}}', '2단계 인증', '화면에 이 6자리 숫자를 입력해 로그인을 완료하세요.'),
            'BindMfa': ('lab115 2단계 인증 설정 코드: {{code}}', '2단계 인증 켜기', '화면에 이 6자리 숫자를 입력하면 2단계 인증이 켜집니다.'),
        },
    },
}


def page(lang: dict, heading: str, purpose: str) -> str:
    # 'sep' joins the two sentences: nothing in Chinese and Japanese, a space in English and Korean.
    sans = lang['fonts'] + BASE
    rounded = "'Nunito','Arial Rounded MT Bold'," + sans
    esc = html.escape
    # Email clients ignore <style> and flexbox: tables and inline styles only.
    return f"""<!DOCTYPE html>
<html lang="{lang['html_lang']}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>lab115</title></head>
<body style="margin:0;padding:0;background:{PAPER_SOFT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{esc(lang['preheader'])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{PAPER_SOFT};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid {LINE};border-radius:20px;">
<tr><td style="padding:32px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://lab115.com/apple-touch-icon.png" width="36" height="36" alt="" style="display:block;border:2px solid {INK};border-radius:11px;"></td>
<td style="padding-left:10px;font-family:{rounded};font-size:22px;font-weight:800;color:{INK};">lab115</td>
</tr></table>
</td></tr>
<tr><td style="padding:28px 32px 0;font-family:{sans};font-size:20px;line-height:28px;font-weight:700;color:{INK};">{esc(heading)}</td></tr>
<tr><td style="padding:16px 32px 0;">
<div style="background:{BRAND_SOFT};border-radius:14px;padding:18px 0;text-align:center;font-family:{MONO};font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;color:{INK};">{{{{code}}}}</div>
</td></tr>
<tr><td style="padding:16px 32px 0;font-family:{sans};font-size:14px;line-height:22px;color:{MUTED};">{esc(purpose)}{lang['sep']}{esc(lang['valid'])}</td></tr>
<tr><td style="padding:6px 32px 32px;font-family:{sans};font-size:14px;line-height:22px;color:{MUTED};">{esc(lang['ignore'])}</td></tr>
</table>
<p style="margin:16px 0 0;font-family:{BASE};font-size:12px;line-height:18px;color:{FAINT};">lab115 · <a href="https://lab115.com" style="color:{FAINT};">lab115.com</a></p>
</td></tr></table>
</body></html>"""


templates = []
for tag, lang in LANGS.items():
    for template_type in TYPES:
        subject, heading, purpose = lang['types'][template_type]
        templates.append({
            'languageTag': tag,
            'templateType': template_type,
            'details': {'subject': subject, 'content': page(lang, heading, purpose), 'contentType': 'text/html', 'sendFrom': SEND_FROM},
        })
(OUT / 'email-templates.json').write_text(json.dumps({'templates': templates}, ensure_ascii=False, indent=2))

# One preview per language: its sign-in email with a sample code, subject on top.
SAMPLE = '482913'
for tag, lang in LANGS.items():
    subject, heading, purpose = lang['types']['SignIn']
    body = page(lang, heading, purpose).replace('{{code}}', SAMPLE)
    banner = f'<p style="margin:0;padding:10px 16px;background:#2f3542;color:#fff;font:13px/18px {BASE};">{html.escape(SEND_FROM)} — {html.escape(subject.replace("{{code}}", SAMPLE))}</p>'
    (OUT / f'preview-{tag}.html').write_text(body.replace('<body style="margin:0;padding:0;background:#faf7f0;">', '<body style="margin:0;padding:0;background:#faf7f0;">' + banner, 1))

assert all('{{code}}' in t['details']['content'] and '{{code}}' in t['details']['subject'] for t in templates)
print('templates:', len(templates), 'languages:', ', '.join(LANGS))
