"""Read the actual PE RT_MANIFEST without executing the apphost or asking for UAC."""
import ctypes as c
from ctypes import wintypes as w
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
k = c.WinDLL('kernel32', use_last_error=True)
k.LoadLibraryExW.argtypes = [w.LPCWSTR, w.HANDLE, w.DWORD]; k.LoadLibraryExW.restype = w.HMODULE
k.FindResourceW.argtypes = [w.HMODULE, c.c_void_p, c.c_void_p]; k.FindResourceW.restype = c.c_void_p
k.LoadResource.argtypes = [w.HMODULE, c.c_void_p]; k.LoadResource.restype = c.c_void_p
k.LockResource.argtypes = [c.c_void_p]; k.LockResource.restype = c.c_void_p
k.SizeofResource.argtypes = [w.HMODULE, c.c_void_p]; k.SizeofResource.restype = w.DWORD
k.FreeLibrary.argtypes = [w.HMODULE]; k.FreeLibrary.restype = w.BOOL
for i, arg in enumerate(sys.argv[1:]):
    expected = 'requireAdministrator' if i == 0 else 'asInvoker'
    h = k.LoadLibraryExW(str(Path(arg).resolve()), None, 0x22)
    if not h: raise c.WinError(c.get_last_error())
    try:
        r = k.FindResourceW(h, c.c_void_p(1), c.c_void_p(24))
        if not r: raise c.WinError(c.get_last_error())
        data = c.string_at(k.LockResource(k.LoadResource(h, r)), k.SizeofResource(h, r))
        level = ET.fromstring(data).find('.//{urn:schemas-microsoft-com:asm.v3}requestedExecutionLevel')
        assert level is not None and level.get('level') == expected, f'{arg}: expected {expected}'
        print(f'OK PE manifest: {expected}: {arg}')
    finally: k.FreeLibrary(h)
if len(sys.argv) < 2: raise SystemExit('usage: python admin-manifest-test.py <public-exe> [dev-exe]')
