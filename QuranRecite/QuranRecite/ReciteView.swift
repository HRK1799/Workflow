import SwiftUI

/// The recitation screen: shows what the model heard while the learner recites. Settled tokens are shown as they
/// are, the tail that can still change in grey.
struct ReciteView: View {
    @EnvironmentObject private var recitation: Recitation

    var body: some View {
        VStack(spacing: 24) {
            Text("Quran Recite").font(.largeTitle.bold())

            ScrollView {
                (Text(recitation.settledText)
                    + Text(recitation.settledText.isEmpty ? "" : " ")
                    + Text(recitation.tentativeText).foregroundColor(.secondary))
                    .font(.title3.monospaced())
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
            }
            .frame(maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.1)))

            Text(recitation.status)
                .font(.footnote)
                .foregroundColor(.secondary)
                .multilineTextAlignment(.center)

            if recitation.isListening {
                Button("Stop") { Task { await recitation.stop() } }
                    .buttonStyle(.bordered)
            } else {
                Button("Recite") { Task { await recitation.recite() } }
                    .buttonStyle(.borderedProminent)
                    .disabled(!recitation.isReady)
            }
        }
        .padding()
    }
}
