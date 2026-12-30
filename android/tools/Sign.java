import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.List;

/** usage: Sign sign in.apk out.apk keystore.p12 alias password minSdk   |   Sign verify apk minSdk */
public class Sign {
    public static void main(String[] a) throws Exception {
        if (a[0].equals("sign")) {
            KeyStore ks = KeyStore.getInstance("PKCS12");
            try (FileInputStream in = new FileInputStream(a[3])) { ks.load(in, a[5].toCharArray()); }
            PrivateKey key = (PrivateKey) ks.getKey(a[4], a[5].toCharArray());
            X509Certificate cert = (X509Certificate) ks.getCertificate(a[4]);
            ApkSigner.SignerConfig cfg = new ApkSigner.SignerConfig.Builder("CERT", key, Arrays.asList(cert)).build();
            List<ApkSigner.SignerConfig> cfgs = Arrays.asList(cfg);
            new ApkSigner.Builder(cfgs).setInputApk(new File(a[1])).setOutputApk(new File(a[2]))
                .setCreatedBy("right-of-way build_apk.py").setMinSdkVersion(Integer.parseInt(a[6]))
                .setV1SigningEnabled(false).setV2SigningEnabled(true).build().sign();
            System.out.println("signed " + a[2]);
        } else {
            ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[1])).setMinCheckedPlatformVersion(Integer.parseInt(a[2])).build().verify();
            System.out.println("verified=" + r.isVerified() + " v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme());
            for (Object e : r.getErrors()) System.out.println("ERROR " + e);
            for (Object e : r.getWarnings()) System.out.println("WARN " + e);
            if (!r.isVerified()) System.exit(1);
        }
    }
}
