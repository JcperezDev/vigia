# Componentes de terceros

Vigia usa estas piezas, cada una con su licencia:

| Componente | Para qué | Licencia |
|---|---|---|
| [LibreHardwareMonitorLib](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) | Temperaturas, relojes y sensores | MPL-2.0 |
| [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) | Ventana de la interfaz. Van las bibliotecas de enlace (`Microsoft.Web.WebView2.*.dll`, `WebView2Loader.dll`); el navegador lo pone Windows | BSD de 3 cláusulas |
| [Microsoft.Diagnostics.Tracing.TraceEvent](https://github.com/microsoft/perfview) | FPS reales y latencia de drivers (eventos ETW). Trae consigo `Microsoft.Diagnostics.NETCore.Client` y `Microsoft.Extensions.*` | MIT |
| `amd64\KernelTraceControl.dll` y `amd64\msdia140.dll` | Dos bibliotecas de Microsoft que vienen dentro del paquete TraceEvent. Van tal cual, sin cambios | De Microsoft, sin código publicado |
| [PawnIO 2.2.0](https://pawnio.eu) | Driver para leer los grados del procesador. Va el instalador oficial firmado, sin cambios (`drivers\PawnIO_setup.exe`); código fuente en [github.com/namazso/PawnIO](https://github.com/namazso/PawnIO) | GPL-2.0 |
| [System.Management](https://github.com/dotnet/runtime) | Consultas WMI | MIT |
| [.NET 10](https://github.com/dotnet/runtime) | El entorno de ejecución, que va incluido para no tener que instalarlo; también `System.IO.Ports` | MIT |
| [BlackSharp.Core](https://github.com/Blacktempel/BlackSharp) | Lo usa LibreHardwareMonitorLib | MPL-2.0 |
| [DiskInfoToolkit](https://github.com/Blacktempel/DiskInfoToolkit) | Lectura de discos; lo usa LibreHardwareMonitorLib | MPL-2.0 |
| [RAMSPDToolkit-NDD](https://github.com/Blacktempel/RAMSPDToolkit) | Lectura de los módulos de memoria; lo usa LibreHardwareMonitorLib | MPL-2.0 |
| [HidSharp](https://software.seekye.com/hidsharp) | Dispositivos USB HID; lo usa LibreHardwareMonitorLib | Apache-2.0 |
| [Mono.Posix.NETStandard](https://github.com/mono/mono) | Lo arrastra LibreHardwareMonitorLib | [Licencia de Mono](https://github.com/mono/mono/blob/master/LICENSE) |
| `WinRT.Runtime.dll` | Puente con las API de Windows; lo añade el SDK de .NET para Windows | De Microsoft (SDK de Windows para .NET) |
| [IBM Plex Sans](https://github.com/IBM/plex) | Tipografía | SIL OFL 1.1 |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | Tipografía de números y comandos | SIL OFL 1.1 |

El logo, el fondo VigiaOS y el resto del código son propios de Vigia.
