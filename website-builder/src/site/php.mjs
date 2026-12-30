// The enquiry form's receiver for hosts with PHP (WB-0701 to WB-0706), and the sample for the mail settings.
const php = (v) => (Array.isArray(v) ? `[${v.map(php).join(', ')}]` : v && typeof v === 'object' ? `[${Object.entries(v).map(([k, x]) => `${php(k)} => ${php(x)}`).join(', ')}]` : typeof v === 'boolean' ? String(v) : typeof v === 'number' ? String(v) : `'${String(v ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);

export function contactPhp({ fields, content, business }) {
  const conf = { name: business.name, to: business.enquiries_to, fields: fields.map((f) => ({ key: f.key, label: f.label, type: f.type, required: f.required })), success: content.form.success, error: content.form.error, consent: 'Please tick the box so that we may answer you.', reply_subject: content.auto_reply.subject, reply_body: content.auto_reply.body };
  return `<?php
// Receives the enquiry form. Made by the website builder. The mail password is NOT in this file:
// it is in mail-settings.php, one level above the public folder.
declare(strict_types=1);
ini_set('display_errors', '0');
$site = ${php(conf)};
$above = dirname(__DIR__);
$store = $above . '/enquiries';
$json = str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json');

function answer(int $status, bool $ok, string $text, array $faults = []): never {
    global $json, $site;
    http_response_code($status);
    header('X-Robots-Tag: noindex');
    header('Cache-Control: no-store');
    if ($json) { header('Content-Type: application/json; charset=utf-8'); echo json_encode(['ok' => $ok, 'message' => $text, 'faults' => $faults], JSON_UNESCAPED_UNICODE); exit; }
    header('Content-Type: text/html; charset=utf-8');
    $h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    echo '<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' . $h($site['name']) . '</title><link rel="stylesheet" href="site.css"></head><body><main class="wrap"><div class="pagehead"><h1>' . ($ok ? 'Thank you' : 'Please check the form') . '</h1><p class="lead">' . $h($text) . '</p></div>';
    if ($faults) { echo '<ul>'; foreach ($faults as $f) echo '<li>' . $h($f) . '</li>'; echo '</ul>'; }
    echo '<p><a href="contact/">Back to the contact page</a></p></main></body></html>';
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Location: contact/', true, 303); exit; }
// the form must have been sent from this website
$from = $_SERVER['HTTP_ORIGIN'] ?? $_SERVER['HTTP_REFERER'] ?? '';
$plain = fn(string $h) => preg_replace('/^www\\\\./', '', strtolower(preg_replace('/:\\\\d+$/', '', $h)));
if ($from !== '' && $plain((string)parse_url($from, PHP_URL_HOST)) !== $plain((string)($_SERVER['HTTP_HOST'] ?? ''))) answer(403, false, $site['error']);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 40000) answer(413, false, 'The message is too long.');
// a field that people cannot see: only a robot fills it in
if (trim((string)($_POST['company_website'] ?? '')) !== '') answer(200, true, $site['success']);

$faults = []; $data = [];
foreach ($site['fields'] as $f) {
    $v = $_POST[$f['key']] ?? '';
    $v = is_string($v) ? trim(str_replace("\\0", '', $v)) : '';
    if (!mb_check_encoding($v, 'UTF-8')) $v = '';
    $max = $f['type'] === 'textarea' ? 5000 : 200;
    if ($f['type'] !== 'textarea') $v = trim(preg_replace('/[\\\\r\\\\n]+/', ' ', $v));
    if ($v === '' && $f['required']) $faults[$f['key']] = $f['label'] . ': please fill this in.';
    elseif (mb_strlen($v) > $max) $faults[$f['key']] = $f['label'] . ': please write less, at most ' . $max . ' characters.';
    elseif ($v !== '' && $f['type'] === 'email' && !filter_var($v, FILTER_VALIDATE_EMAIL)) $faults[$f['key']] = $f['label'] . ': this address does not look right.';
    elseif ($v !== '' && $f['type'] === 'tel' && !preg_match('/^[+()\\\\d][\\\\d ()\\\\-]{6,20}$/', $v)) $faults[$f['key']] = $f['label'] . ': this number does not look right.';
    $data[$f['label']] = $v;
}
if (empty($_POST['agree'])) $faults['agree'] = $site['consent'];
if ($faults) answer(422, false, 'Please correct the marked fields.', $faults);

if (!is_dir($store) && !@mkdir($store, 0700, true)) { error_log('enquiries folder cannot be made'); answer(500, false, $site['error']); }
@file_put_contents($store . '/.htaccess', "Require all denied\\n");
// at most five messages in ten minutes from one address
$mark = $store . '/.tries-' . substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d')), 0, 20);
$tries = array_filter(array_map('intval', @file($mark) ?: []), fn($t) => $t > time() - 600);
if (count($tries) >= 5) answer(429, false, 'Too many messages in a short time. Please wait ten minutes, or call us.');
$tries[] = time();
@file_put_contents($mark, implode("\\n", $tries), LOCK_EX);
foreach (glob($store . '/.tries-*') ?: [] as $old) if (filemtime($old) < time() - 86400) @unlink($old);

// kept on the server before any email is sent
$email = ''; foreach ($site['fields'] as $f) if ($f['type'] === 'email') $email = $data[$f['label']];
$line = json_encode(['at' => date('c'), 'agreed' => true] + $data, JSON_UNESCAPED_UNICODE);
if (@file_put_contents($store . '/' . date('Y-m') . '.jsonl', $line . "\\n", FILE_APPEND | LOCK_EX) === false) { error_log('enquiry cannot be saved'); answer(500, false, $site['error']); }

$settings = is_file($above . '/mail-settings.php') ? (include $above . '/mail-settings.php') : null;
$sent = false;
if (is_array($settings)) {
    $text = ''; foreach ($data as $k => $v) if ($v !== '') $text .= $k . ': ' . $v . "\\n";
    $to = array_filter(array_map('trim', explode(',', $settings['to'] ?? $site['to'])));
    $sent = mail_out($settings, $to, 'New enquiry from the website', $text . "\\nSent from the website of " . $site['name'], $email);
    if ($sent && $email !== '' && $site['reply_body'] !== '') mail_out($settings, [$email], $site['reply_subject'], $site['reply_body'], $to[0] ?? '');
} else error_log('mail-settings.php is missing: the enquiry was saved, but no email was sent');
answer(200, true, $sent ? $site['success'] : $site['success'] . ' If you need a quick answer, please call us as well.');

/** Sends one email through the mailbox of the business (SMTP with encryption). */
function mail_out(array $s, array $to, string $subject, string $text, string $reply): bool {
    $clean = fn($x) => trim(preg_replace('/[\\\\r\\\\n]+/', ' ', (string)$x));
    $secure = $s['secure'] ?? ((int)$s['port'] === 465 ? 'ssl' : 'tls');
    $c = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $s['host'] . ':' . (int)$s['port'], $no, $why, 15);
    if (!$c) { error_log('mail server not reached: ' . $why); return false; }
    stream_set_timeout($c, 15);
    $read = function () use ($c) { $out = ''; while (($l = fgets($c, 1024)) !== false) { $out .= $l; if (strlen($l) < 4 || $l[3] !== '-') break; } return $out; };
    $say = function (string $cmd, string $want) use ($c, $read) { if ($cmd !== '') fwrite($c, $cmd . "\\r\\n"); $r = $read(); if (!preg_match('/^(' . $want . ')/', $r)) throw new RuntimeException(trim(substr($r, 0, 200))); return $r; };
    try {
        $me = preg_replace('/[^a-z0-9.\\\\-]/i', '', $_SERVER['SERVER_NAME'] ?? 'localhost') ?: 'localhost';
        $say('', '220'); $say('EHLO ' . $me, '250');
        if ($secure === 'tls') { $say('STARTTLS', '220'); if (!stream_socket_enable_crypto($c, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('no encryption'); $say('EHLO ' . $me, '250'); }
        if (($s['user'] ?? '') !== '') { $say('AUTH LOGIN', '334'); $say(base64_encode($s['user']), '334'); $say(base64_encode($s['password']), '235'); }
        $from = $clean($s['from'] ?? $s['user']);
        $say('MAIL FROM:<' . $from . '>', '250');
        foreach ($to as $t) $say('RCPT TO:<' . $clean($t) . '>', '25[01]');
        $say('DATA', '354');
        $word = fn($x) => '=?UTF-8?B?' . base64_encode($x) . '?=';
        global $site;
        $head = ['Date: ' . date('r'), 'From: ' . $word($site['name']) . ' <' . $from . '>', 'To: ' . implode(', ', array_map($clean, $to)), 'Subject: ' . $word($clean($subject)), 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . (explode('@', $from)[1] ?? $me) . '>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', 'Auto-Submitted: auto-generated'];
        if ($reply !== '') $head[] = 'Reply-To: <' . $clean($reply) . '>';
        $say(implode("\\r\\n", $head) . "\\r\\n\\r\\n" . chunk_split(base64_encode($text)) . '.', '250');
        fwrite($c, "QUIT\\r\\n"); fclose($c);
        return true;
    } catch (Throwable $e) { error_log('mail not sent: ' . $e->getMessage()); fclose($c); return false; }
}
`;
}

export const mailSample = (business) => `<?php
// 1. Upload this file one level ABOVE the public folder (beside it, not inside it).
// 2. Rename it to mail-settings.php
// 3. Fill in the values from the email page of your hosting panel. The client can type the password.
return [
    'host' => 'smtp.example.com',      // the outgoing mail server
    'port' => 465,                     // 465 or 587
    'user' => ${php(business.email || 'name@your-domain')},   // the mailbox that sends
    'password' => 'TYPE IT HERE',
    'from' => ${php(business.email || 'name@your-domain')},   // normally the same mailbox
    'to' => ${php(business.enquiries_to || business.email)},     // who receives the enquiries; several with a comma between them
];
`;
