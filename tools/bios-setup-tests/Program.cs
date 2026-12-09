// Invoca solo la batería simulada; nunca construye el adaptador real.
var result = Vigia.BiosSetup.SelfTest();
Console.WriteLine(result);
return result.Split('\n').Any(line => line.StartsWith("FAIL")) ? 1 : 0;
