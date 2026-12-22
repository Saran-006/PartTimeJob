# Local Nginx demo

1. Start the four backend services. They listen on loopback ports 8081–8084.
2. Build the frontend from `Frontend`:

   ```powershell
   npm run build
   ```

3. From the Nginx installation directory (the directory containing
   `nginx.exe`), test the config, stop the default instance, and start with
   this config:

   ```powershell
   .\nginx.exe -t -c "D:\Saran\PartTimeJob\nginx\nginx.conf"
   .\nginx.exe -s quit
   .\nginx.exe -c "D:\Saran\PartTimeJob\nginx\nginx.conf"
   ```

   If the project is moved, update the frontend `root` path in `nginx.conf`.
4. Open `http://localhost` on this computer or `http://<computer-LAN-IP>` from
   another device on the same LAN. This config only allows loopback and private
   IPv4 client addresses. Public internet exposure is intentionally not enabled.

If Windows Firewall blocks other LAN devices, run the following in an
Administrator PowerShell to allow Nginx on port 80 from the local subnet:

```powershell
New-NetFirewallRule -DisplayName 'PartTimeJobs Nginx LAN Demo' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 80 -RemoteAddress LocalSubnet -Profile Any
```
