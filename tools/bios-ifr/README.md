# Lector BIOS IFR, solo archivos

Biblioteca C# y consola para .NET 10, sin paquetes externos. Extraen ajustes del almacén buffer `Setup` con GUID `EC87D643-EBA4-4BB5-A1E5-3F3E36B20DA9`. No acceden al firmware instalado, no requieren administrador y no utilizan la red.

Desde la raíz del repositorio, en PowerShell:

```powershell
$dotnet = Join-Path $env:USERPROFILE '.dotnet/dotnet.exe'
& $dotnet build tools/bios-ifr/Cli/bios-ifr.csproj -c Release
New-Item -ItemType Directory -Force tools/bios-ifr/results | Out-Null
& $dotnet tools/bios-ifr/Cli/bin/Release/net10.0/bios-ifr.dll out/bios/E7D75AMS.1R3 --json tools/bios-ifr/results/lectura.json
```

La sintaxis de la consola es `bios-ifr <imagen> [--setup <dump.bin>] --json <salida.json>`. La carpeta de salida debe existir y el archivo de salida debe ser **nuevo**. La consola nunca sobrescribe archivos existentes. Termina con código 0 si genera el JSON y con 1 ante argumentos o datos inválidos. Los avisos se escriben en stderr.

`--setup` acepta solamente un archivo local con los bytes crudos del almacén, sin cabecera ni atributos. Su tamaño debe coincidir exactamente con el declarado en IFR. En esta misión se utilizaron exclusivamente dumps sintéticos. Sin dump se omiten `current` y `currentText`; no se sustituyen por defaults.

```powershell
& $dotnet run --project tools/bios-ifr/tests/Tests.csproj -c Release
& tools/bios-ifr/tests/cli-tests.ps1
# Contraste adicional opcional con la biblioteca estándar del intérprete ya instalado:
python tools/bios-ifr/tests/verify_image.py out/bios/E7D75AMS.1R3 tools/bios-ifr/results/lectura.json
```

El segundo comando requiere haber compilado antes la consola y las pruebas en Release. Los tests de consola crean sus propios archivos sintéticos en `results/`. Este directorio y los productos de compilación se excluyen de Git.

La biblioteca se referencia con `BiosIfr/BiosIfr.csproj`:

```csharp
using BiosIfr;

Catalog catalogo = FirmwareReader.Read(File.ReadAllBytes(rutaImagen));
List<Setting> ajustes = catalogo.ReadSettings(); // O pasar un byte[] de pruebas.
```

`IfrParser.ParsePackage` y `HiiStrings.Parse` también aceptan paquetes HII independientes. `LzmaAlone.Decode` recibe el flujo completo en formato alone. Los límites de entrada, descompresión y profundidad están en la biblioteca.

El JSON incluye `statistics`, `formSets`, `compressionSections`, `warnings` y `settings`. Cada ajuste conserva nombre, ayuda, formulario, identificadores, offset, tamaño, opciones, defaults, condiciones como árbol, duplicados y visibilidad. Los valores enteros se serializan sin pérdida por .NET; consumidores JavaScript deben evitar convertir números de 64 bits a `Number` sin control.

`visible` describe las condiciones IFR asociadas, sin reconstruir la navegación del menú. `grayoutif` conocido mantiene la visibilidad y desactiva `selectable`. Cualquier condición desconocida conserva `visible: "desconocido"`. Se distinguen booleanos y enteros; una constante entera aislada no se interpreta como booleano. Un prompt vacío permanece vacío. `dupes` contiene otras preguntas con el mismo nombre no vacío y distinto offset; no elige una familia de CPU.

Los defaults son una lista con su clase, valor y origen. Se conservan declaraciones de prioridad diferente sin convertirlas en el valor actual. Las opciones conservan sus propias condiciones; una opción suprimida no suprime toda la pregunta.

Resultados, veinte ejemplos y límites: [informe de ejecución](../../docs/informes/CODEX_BIOS_IFR.md).

Para generar el catálogo compacto embebido de la placa y BIOS verificadas, sin acceder al firmware instalado:

```powershell
& $dotnet run --project tools/bios-ifr/Cli -- --catalog out/bios/E7D75AMS.1R3 app/Vigia/bios/MS-7D75_1.R3.json
```

La salida debe ser nueva. Esta modalidad exige el SHA-256 de la imagen oficial, 1.965 ajustes y Setup de 3.054 bytes. Incluye los metadatos y las preguntas necesarias para evaluar las condiciones con `BiosIfr`; la app no abre ni descomprime la imagen en tiempo de ejecución.

`Vigia.exe --bios-leer salida.json` consulta Setup y vuelca valores, visibilidad y motivos de solo lectura. Requiere permisos de administrador y una placa/versión exactas; no escribe variables ni sobrescribe una salida existente. Código 0 si pudo leer; 2 si falta compatibilidad, permiso o no pudo guardar. Las pruebas de escritura usan exclusivamente `IFirmwareVars` simulado: `dotnet run --project tools/bios-setup-tests -p:Canal=dev`.
