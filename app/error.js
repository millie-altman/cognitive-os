"use client";

export default function PageError({ reset }) {
  return <main><h1>Let’s try again</h1>
    <p role="alert">This page couldn’t load. Check that the local app is running.</p>
    <button onClick={reset}>Try again</button>
  </main>;
}