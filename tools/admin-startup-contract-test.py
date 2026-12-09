"""Source security gates; complements linked-code tests, never an elevated VM certification."""
from pathlib import Path
import xml.etree.ElementTree as ET
r = Path(__file__).resolve().parents[1]
def src(p): return (r / p).read_text(encoding='utf-8-sig')
ns = {'a': 'urn:schemas-microsoft-com:asm.v3'}
assert ET.fromstring(src('app/Vigia/app.manifest')).find('.//a:requestedExecutionLevel', ns).get('level') == 'requireAdministrator', 'public app must always request administrator'
p = src('app/Vigia/Program.cs'); tray = src('app/Vigia/Tray.cs')
assert 'new MainForm(startHidden: true)' in p and 'if (args.Length >= 1 && args[0] == AutoStart.Arg) return 0;' in p
assert '_ = SetRestingAsync(false);' in tray[tray.index('void ShowFromTray'):tray.index('void Notify')], 'tray must wake suspended WebView'
assert '!Elevation.IsAdmin && AdminOps.Names.Contains(cmd0)' in p, 'already-admin UI executes directly, no redundant UAC'
s = src('app/Puente/Setup.cs')
assert 'SecureStartup.Migrate' in s and 'SecureStartup.Remove' in s, 'installer and uninstall use validated shared implementation'
assert 'Native.RunAsShellUser(exe, "--install-check"' not in s, 'public manifest cannot run an unprivileged health probe (740)'
assert 'Native.RunAsShellUser(exe, "", dir)' not in s, 'updated public app must not be relaunched with filtered shell token'
for f in ('Setup.cs', 'Native.cs', 'Program.cs', 'SensorService.cs'):
    code = '\n'.join(l for l in src('app/Puente/' + f).splitlines() if not l.lstrip().startswith('//'))
    for bad in ('Sys("schtasks.exe")', 'Sys("sc.exe")', 'Sys("powershell.exe")', 'Sys("cmd.exe")', 'EncodedCommand'):
        assert bad not in code, f'{f}: shell persistence regression: {bad}'
a = src('app/Vigia/AutoStart.cs')
assert 'SecureStartup.Set' in a and 'SecureStartup.Migrate' in a
assert 'RunEntry() is not null ||' not in a, 'legacy Run is not proof elevated startup works'
assert 'app/Shared' in src('tools/release.sh'), 'shared installer changes must participate in version-change gate'
assert 'new(0, 21, 12)' in s, 'rollback/install floor must exclude pre-scheduler-control versions'
assert 'SecureStartup.Remove();' in s, 'uninstall must not depend on a healthy current executable'
health = s[s.index('static string? HealthCheck'):s.index('// ---------------------------------------------------------------- volver atrás')]
assert 'StartupPolicy.ProtectionProblem(Layout.Root)' in health, 'healthcheck elevated launch needs strict all-SID ACL verification'
assert 'preserveAbsent' in src('app/Shared/SecureStartup.cs'), 'upgrade without startup source must preserve historical opt-out'
print('OK public manifest, tray, broker, update and installer security contracts')
