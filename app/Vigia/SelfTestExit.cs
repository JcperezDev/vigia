namespace Vigia;

// Barrera solo del comando --selftest; no cambia el manejo de excepciones de la interfaz.
internal static class SelfTestExit
{
    internal static int RunSelfTest(string output, Func<int> run, TextWriter error)
    {
        try { return run(); }
        catch (Exception e) when (RecoverableSelfTest(e))
        {
            // Nunca publicar Message/ToString: pueden contener rutas, nombres o datos del equipo.
            var kind = e switch
            {
                InvalidOperationException => nameof(InvalidOperationException),
                UnauthorizedAccessException => nameof(UnauthorizedAccessException),
                IOException => nameof(IOException),
                _ => nameof(Exception)
            };
            var diagnostic = $"FAIL --selftest: ejecución interrumpida ({kind}); informe incompleto.";
            try { File.WriteAllText(output, diagnostic + Environment.NewLine); }
            catch (Exception writeError) when (RecoverableSelfTest(writeError))
            {
                diagnostic += " --selftest: no se pudo escribir la salida; no usar un informe anterior.";
            }
            try { error.WriteLine(diagnostic); }
            catch (Exception writeError) when (RecoverableSelfTest(writeError)) { }
            return 2;
        }
    }

    static bool RecoverableSelfTest(Exception e)
    {
        if (e is OutOfMemoryException or StackOverflowException or AccessViolationException) return false;
        if (e is AggregateException aggregate) return aggregate.InnerExceptions.All(RecoverableSelfTest);
        return e.InnerException is null || RecoverableSelfTest(e.InnerException);
    }
}
