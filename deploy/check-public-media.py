"""Send synthetic audio between two clients through the public LiveKit endpoint.

Requires livekit==1.2.1 in .tools/media-probe-deps and private, short-lived,
room-scoped credentials in .local/media-probe.json. Never uses device audio.
"""
import asyncio
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / '.tools/media-probe-deps'))
from livekit import rtc


async def check():
    config = json.loads((root / '.local/media-probe.json').read_text())
    publisher, subscriber = rtc.Room(), rtc.Room()
    received = asyncio.Event()
    tasks = []

    async def consume(track):
        stream = rtc.AudioStream(track, sample_rate=48000, num_channels=1)
        try:
            async for event in stream:
                if event.frame.samples_per_channel > 0:
                    received.set()
                    return
        finally:
            await stream.aclose()

    @subscriber.on('track_subscribed')
    def subscribed(track, publication, participant):
        if track.kind == rtc.TrackKind.KIND_AUDIO:
            tasks.append(asyncio.create_task(consume(track)))

    source = None
    try:
        await asyncio.wait_for(subscriber.connect(config['url'], config['subscriber']), 25)
        print('PASS public subscriber connection', flush=True)
        await asyncio.wait_for(publisher.connect(config['url'], config['publisher']), 25)
        print('PASS public publisher connection', flush=True)
        source = rtc.AudioSource(48000, 1)
        track = rtc.LocalAudioTrack.create_audio_track('deployment-synthetic-audio', source)
        options = rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE)
        await asyncio.wait_for(publisher.local_participant.publish_track(track, options), 15)
        for _ in range(300):
            frame = rtc.AudioFrame.create(48000, 1, 480)
            await source.capture_frame(frame)
            if received.is_set():
                break
            await asyncio.sleep(.01)
        await asyncio.wait_for(received.wait(), 10)
        print('PASS synthetic audio received across public media transport', flush=True)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await asyncio.gather(publisher.disconnect(), subscriber.disconnect(), return_exceptions=True)
        if source:
            await source.aclose()


if __name__ == '__main__':
    asyncio.run(check())
