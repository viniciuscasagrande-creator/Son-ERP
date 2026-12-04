# Liga, desliga ou mostra o Postgres de desenvolvimento do disk-novo (porta 5433, dados em E:\Sons_ERP\pgdata).
# Uso: powershell -ExecutionPolicy Bypass -File E:\Sons_ERP\banco.ps1 [ligar|desligar|status]
param([ValidateSet('ligar', 'desligar', 'status')] [string]$acao = 'ligar')
$pgctl = 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe'
$dados = 'E:\Sons_ERP\pgdata'
switch ($acao) {
  'ligar'    { & $pgctl -D $dados -o '-p 5433' -l "$dados\server.log" -w start }
  'desligar' { & $pgctl -D $dados -m fast stop }
  'status'   { & $pgctl -D $dados status }
}
