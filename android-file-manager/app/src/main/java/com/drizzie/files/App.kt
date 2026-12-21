package com.drizzie.files

import android.app.Application
import com.drizzie.files.data.ConnectionStore
import com.drizzie.files.server.ShareController
import com.drizzie.files.transfer.TransferManager
import com.drizzie.files.vfs.VfsRegistry
import org.bouncycastle.jce.provider.BouncyCastleProvider
import java.security.Security

class App : Application() {
    lateinit var connections: ConnectionStore
        private set
    lateinit var registry: VfsRegistry
        private set
    lateinit var transfers: TransferManager
        private set
    lateinit var share: ShareController
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this
        // O Android traz uma versão reduzida do BouncyCastle: troca pela completa (SSH/SMB precisam).
        Security.removeProvider("BC")
        Security.insertProviderAt(BouncyCastleProvider(), 1)

        connections = ConnectionStore(this)
        registry = VfsRegistry(connections)
        transfers = TransferManager(this, registry)
        share = ShareController(this)
        transfers.clearOpenCache()
    }

    companion object {
        lateinit var instance: App
            private set
    }
}
