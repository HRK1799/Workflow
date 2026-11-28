import Foundation
import TajweedFormer

/// Runs Quran Lab's TajweedFormer model on the device. The SDK hears the recitation and reports what it heard;
/// this app shows that output as it is and judges nothing.
@MainActor
final class Recitation: ObservableObject {
    /// Tokens that will not change any more in this take.
    @Published private(set) var settledText = ""
    /// The tail of the take, still changing.
    @Published private(set) var tentativeText = ""
    @Published private(set) var status = "Getting the model ready…"
    @Published private(set) var isReady = false
    @Published private(set) var isListening = false

    /// One Client per process, with the key from Info.plist (QuranLabKey = $(QURANLAB_KEY) from Secrets.xcconfig).
    private let client: TajweedClient?
    private var model: TajweedModel?
    private var session: TajweedSession?

    init() {
        let key = Bundle.main.object(forInfoDictionaryKey: "QuranLabKey") as? String ?? ""
        do {
            client = try TajweedClient(key: key)
        } catch {
            client = nil
            status = Self.describe(error)
        }
    }

    /// At first launch: download the model ahead of the first recitation, then open it.
    func start() async {
        guard let client, model == nil else { return }
        do {
            try await client.prefetch()
            model = try await client.model()
            isReady = true
            status = "Tap Recite and recite an ayah."
            #if DEBUG
            if UserDefaults.standard.bool(forKey: "QuranLabSample") { await playSampleClip() }
            #endif
        } catch {
            status = Self.describe(error)
        }
    }

    /// One take from the microphone; it ends after 1.5 s of silence, on Stop, or when the app leaves the foreground.
    func recite() async {
        guard let model, !isListening else { return }
        settledText = ""
        tentativeText = ""
        isListening = true
        status = "Listening…"
        do {
            let session = try await model.listen(options: .init(endOnSilenceMs: 1500))
            self.session = session
            for await chunk in session.chunks { show(chunk.decoded) }
            _ = try? await session.finish()
            status = "Tap Recite for another take."
        } catch {
            status = Self.describe(error)
        }
        session = nil
        isListening = false
    }

    func stop() async {
        _ = try? await session?.finish()
    }

    private func show(_ decoded: TajweedDecoded) {
        let names = decoded.tokens.map(\.name)
        let settled = min(decoded.settled, names.count)
        settledText = names.prefix(settled).joined(separator: " ")
        tentativeText = names.dropFirst(settled).joined(separator: " ")
    }

    #if DEBUG
    /// Debug builds only, with the launch argument `-QuranLabSample YES`: plays the model's first sample clip
    /// through the same path as the microphone and prints what the model heard and the SDK's diagnosis.
    private func playSampleClip() async {
        guard let client, let model, let clip = model.sampleClips.first else {
            print("QuranLabSample: this model has no sample clips")
            return
        }
        do {
            let session = try await model.listen(from: clip, options: .init(pace: .fast))
            for await chunk in session.chunks {
                show(chunk.decoded)
                if chunk.decoded.isFinal { print("QuranLabSample heard (\(clip.name)): \(chunk.decoded.text)") }
            }
            _ = try await session.finish()
        } catch {
            print("QuranLabSample: \(Self.describe(error))")
        }
        print("QuranLabDiagnose: \(await client.diagnose().json)")
    }
    #endif

    private static func describe(_ error: Error) -> String {
        if let error = error as? TajweedError { return "\(error.code): \(error.fix)" }
        return error.localizedDescription
    }
}
